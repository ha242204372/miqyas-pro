#!/usr/bin/env python3
"""Extract PTB Class 9 Physics MCQs with the Biology content-stream reader.

English formulas are rebuilt from page spans so superscripts stay attached.
Urdu is re-read from the same Nastaleeq runs Biology decodes, with wrapped
option lines kept top to bottom and low marks kept on their own baseline.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

LETTERS = "ABCD"
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/physics")
BANK_PATH = ROOT / "src" / "db" / "data" / "physics-9-adnan.json"

CHAPTERS = {
    1: "physical-quantities-measurements",
    2: "kinematics",
    3: "dynamics",
    4: "turning-effects-of-force",
    5: "work-energy-and-power",
    6: "mechanical-properties-of-matter",
    7: "thermal-properties-of-matter",
    8: "magnetism",
    9: "nature-of-science",
}


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
LAYOUT = _load("extract_adnan_layout", "extract-adnan-layout.py")


def answer_key(pdf: Path) -> dict[int, str]:
    text = "\n".join(page.get_text() for page in pymupdf.open(pdf))
    head = text.rsplit("Answer Key", 1)[0] if "Answer Key" in text else text
    found: dict[int, str] = {}
    for number, letter in re.findall(r"(?m)^\s*(\d{1,3})\s+([A-D])\s*$", head[-3500:]):
        found[int(number)] = letter
    if len(found) < 4:
        raise SystemExit(f"{pdf.name}: answer key was not found")
    expected = max(found)
    missing = [n for n in range(1, expected + 1) if n not in found]
    if missing:
        raise SystemExit(f"{pdf.name}: answer key missing {missing[:12]}")
    return {n: found[n] for n in range(1, expected + 1)}


def page_spans(page: pymupdf.Page) -> list[dict]:
    spans = []
    for block in page.get_text("dict").get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = span.get("text") or ""
                if not text.strip():
                    continue
                box = span["bbox"]
                spans.append(
                    {
                        "text": text,
                        "x": box[0],
                        "y": box[1],
                        "x1": box[2],
                        "y1": box[3],
                        "size": span.get("size") or 11,
                        "font": span.get("font") or "",
                        "flags": span.get("flags") or 0,
                    }
                )
    return spans


def _english(span: dict) -> bool:
    font = span["font"]
    return "Jameel" not in font and "Nastaleeq" not in font


def _line_groups(spans: list[dict], y_tol: float = 3.6) -> list[list[dict]]:
    ordered = sorted(spans, key=lambda span: (span["y"], span["x"]))
    lines: list[list[dict]] = []
    for span in ordered:
        host = None
        for line in lines:
            line_y = sum(item["y"] for item in line) / len(line)
            if abs(span["y"] - line_y) <= y_tol:
                host = line
                break
        if host is None:
            lines.append([span])
        else:
            host.append(span)
    return lines


def _option_columns(letters: list[dict]) -> list[tuple[float, float]]:
    ordered = sorted(letters, key=lambda span: span["x"])[:4]
    bounds = []
    for col, letter in enumerate(ordered):
        x0 = letter["x"] - 4
        x1 = ordered[col + 1]["x"] - 4 if col < 3 else letter["x"] + 175
        bounds.append((x0, x1))
    return bounds


def _columns_touched(line: list[dict], bounds: list[tuple[float, float]]) -> int:
    touched = 0
    for x0, x1 in bounds:
        if any(x0 <= span["x"] < x1 and span["x"] > 24 for span in line):
            touched += 1
    return touched


_SUPERSCRIPT = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
_SUBSCRIPT = str.maketrans("0123456789+-", "₀₁₂₃₄₅₆₇₈₉₊₋")


def _script_text(text: str) -> str:
    return text.strip().replace("−", "-").translate(_SUPERSCRIPT)


def _sub_text(text: str) -> str:
    return text.strip().replace("−", "-").translate(_SUBSCRIPT)


def _is_script_token(span: dict) -> bool:
    text = span["text"].strip().replace("−", "-")
    if span["size"] > 8.8:
        return False
    return bool(re.fullmatch(r"[+\-]?\d+", text) or text in {"′", "'", "″"})


def _math_line(spans: list[dict]) -> bool:
    return not any(re.search(r"[A-Za-z]{4,}", span["text"]) for span in spans)


def join_formula(spans: list[dict]) -> str:
    """Join English text, keeping subscripts, superscripts, and stacked fractions."""
    items = [dict(span) for span in spans if span["text"].strip()]
    if not items:
        return ""
    scripts = [span for span in items if _is_script_token(span)]
    # A small letter under E, v, or a similar host is a subscript, not a formula variable.
    for span in items:
        if span in scripts or span["size"] > 8.4 or not re.fullmatch(r"[A-Za-z]", span["text"].strip()):
            continue
        host = next(
            (
                other
                for other in items
                if other["size"] >= 9.5
                and re.search(r"[A-Za-z]$", other["text"].strip())
                and -1 <= span["x"] - other["x1"] <= 2.2
                and 2.4 <= span["y"] - other["y"] <= 6.5
            ),
            None,
        )
        if host:
            scripts.append(span)
    bases = [span for span in items if span not in scripts]
    # A small number with another token under it is a numerator, not an exponent.
    promoted = []
    for script in scripts:
        below = [
            other
            for other in items
            if other is not script
            and 4.5 <= other["y"] - script["y"] <= 12
            and abs(other["x"] - script["x"]) <= 8
        ]
        host_left = [
            other
            for other in items
            if other is not script
            and not _is_script_token(other)
            and other["x1"] <= script["x"] + 2.4
            and abs(other["y"] - script["y"]) <= 8
        ]
        denominator = [
            other
            for other in below
            if not _is_script_token(other)
            and not re.fullmatch(r"[A-Za-z]", other["text"].strip())
            and other["x1"] >= script["x"] - 2
            and other["x"] <= script["x1"] + 6
        ]
        prose_left = any(len(host["text"].strip()) > 3 for host in host_left)
        stacked_digit = any(
            other is not script
            and re.fullmatch(r"\d+", other["text"].strip())
            and 4.5 <= abs(other["y"] - script["y"]) <= 12
            and abs(other["x"] - script["x"]) <= 4
            for other in items
        )
        letter_host = any(
            other is not script
            and re.search(r"[A-Za-z]$", other["text"].strip())
            and -1 <= script["x"] - other["x1"] <= 3
            and abs(other["y"] - script["y"]) <= 8
            for other in items
        )
        if stacked_digit and not letter_host and re.fullmatch(r"\d+", script["text"].strip()):
            promoted.append(script)
        elif denominator and (not host_left or prose_left) and re.fullmatch(r"\d+", script["text"].strip()):
            promoted.append(script)
    for script in promoted:
        scripts.remove(script)
        bases.append(script)
    attached: dict[int, str] = {}
    claimed: set[int] = set()

    def _script_rank(span: dict) -> tuple:
        raw = span["text"].strip()
        prime = 1 if raw in {"′", "'", "″"} else 0
        return (prime, span["x"], span["y"])

    for script in sorted(scripts, key=_script_rank):
        y_tol = 6.5 if re.fullmatch(r"[A-Za-z]", script["text"].strip()) else 9.2
        left = [
            span
            for span in bases
            if -1.0 <= script["x"] - span["x1"] <= 6 and abs(span["y"] - script["y"]) <= y_tol
        ]
        host = max(left, key=lambda span: span["x1"]) if left else None
        if host and "√" in host["text"] and re.fullmatch(r"\d+", script["text"].strip()):
            stacked = any(
                other is not script
                and re.fullmatch(r"\d+", other["text"].strip())
                and 4.5 <= other["y"] - script["y"] <= 12
                and abs(other["x"] - script["x"]) <= 6
                for other in items
            )
            if stacked:
                host = None
        if host is None:
            # A square sits just right of a subscript, so the base can be farther left.
            near_sub = [
                span
                for span in scripts
                if id(span) in claimed
                and 0 <= script["x"] - span["x1"] <= 8
                and script["y"] < span["y"] - 1.2
            ]
            if near_sub and re.fullmatch(r"\d+", script["text"].strip()):
                sub = max(near_sub, key=lambda span: span["x1"])
                host = max(
                    (
                        span
                        for span in bases
                        if id(span) in attached
                        and span["x1"] <= script["x"] + 1
                        and abs(span["y"] - sub["y"]) <= 8
                    ),
                    key=lambda span: span["x1"],
                    default=None,
                )
        if host is None:
            bases.append(script)
            continue
        claimed.add(id(script))
        raw = script["text"].strip()
        if raw in {"′", "'", "″"}:
            mark = "′" if raw != "″" else "″"
        elif re.fullmatch(r"[A-Za-z]", raw):
            if host["size"] < 9.5 or abs(script["y"] - host["y"]) < 1.4:
                bases.append(script)
                claimed.discard(id(script))
                continue
            letters = {"a": "ₐ", "e": "ₑ", "i": "ᵢ", "k": "ₖ", "p": "ₚ", "x": "ₓ"}
            mark = letters.get(raw, raw)
        elif script["y"] >= host["y"] + 1.3:
            mark = _sub_text(raw)
        else:
            mark = _script_text(raw)
        attached[id(host)] = attached.get(id(host), "") + mark
    bases = [span for span in bases if id(span) not in claimed]
    def render_spans(chosen: list[dict]) -> str:
        ordered = sorted(chosen, key=lambda span: span["x"])
        text = ""
        prev = None
        for span in ordered:
            piece = span["text"].replace("\xa0", " ")
            if prev and text and not text.endswith(" ") and not piece.startswith(" ") and span["x"] - prev["x1"] > 1.2:
                text += " "
            text += piece + attached.get(id(span), "")
            prev = span
        return re.sub(r"\s+", " ", text).strip()

    def fractionate(tokens: list[dict]) -> list[dict]:
        """Replace a stacked numerator and denominator with one inline fraction span."""
        remaining = list(tokens)
        made = []
        changed = True
        while changed:
            changed = False
            remaining.sort(key=lambda span: (span["y"], span["x"]))
            for lower in list(remaining):
                above = [
                    span
                    for span in remaining
                    if span is not lower
                    and 4.6 <= lower["y"] - span["y"] <= 12
                    and span["x1"] >= lower["x"] - 1.5
                    and span["x"] <= lower["x1"] + 1.5
                    and not re.search(r"[A-Za-z]{4,}", span["text"])
                ]
                if not above or re.search(r"[A-Za-z]{4,}", lower["text"]):
                    continue
                den = [
                    span
                    for span in remaining
                    if abs(span["y"] - lower["y"]) <= 2.2
                    and span["x"] >= min(item["x"] for item in above) - 6
                    and span["x1"] <= max(item["x1"] for item in above) + 8
                    and not re.search(r"[A-Za-z]{4,}", span["text"])
                ]
                # Grow the stack across a short formula such as m₁v₁ over m₂v₂.
                grew = True
                while grew and den:
                    grew = False
                    left = min(span["x"] for span in above + den) - 4.5
                    right = max(span["x1"] for span in above + den) + 4.5
                    top = sum(span["y"] for span in above) / len(above)
                    for span in remaining:
                        if span in above or span in den or re.search(r"[A-Za-z]{4,}", span["text"]):
                            continue
                        if not (left <= span["x"] <= right or left <= span["x1"] <= right):
                            continue
                        partner = any(
                            other is not span
                            and abs(other["x"] - span["x"]) <= 6
                            and 4.6 <= abs(other["y"] - span["y"]) <= 12
                            for other in remaining
                        )
                        if not partner:
                            continue
                        if abs(span["y"] - top) <= 2.4:
                            above.append(span)
                            grew = True
                        elif abs(span["y"] - lower["y"]) <= 2.2:
                            den.append(span)
                            grew = True
                if not den:
                    continue
                frac = {
                    "text": f"{render_spans(above)}/{render_spans(den)}",
                    "x": min(span["x"] for span in above + den),
                    "x1": max(span["x1"] for span in above + den),
                    "y": min(span["y"] for span in above),
                    "size": 11,
                    "font": "Calibri",
                    "flags": 0,
                }
                drop = {id(span) for span in above + den}
                remaining = [span for span in remaining if id(span) not in drop]
                remaining.append(frac)
                made.append(frac)
                changed = True
                break
        return remaining

    bases = fractionate(bases)
    lines = _line_groups(bases, 5.0)
    lines.sort(key=lambda line: sum(span["y"] for span in line) / len(line))
    parts = [render_spans(line) for line in lines]
    repaired = []
    for part in parts:
        lead = re.match(r"^([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*(.*)$", part)
        if lead and repaired:
            repaired[-1] = repaired[-1] + lead.group(1)
            if lead.group(2):
                repaired.append(lead.group(2))
            continue
        repaired.append(part)
    text = re.sub(r"\s+", " ", " ".join(part for part in repaired if part)).strip()
    text = re.sub(r"\s+([⁻⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]+)", r"\1", text)
    text = re.sub(r"\s*/\s*", "/", text)
    return text


def join_stem_math(spans: list[dict]) -> str:
    return join_formula([span for span in spans if span["x"] < 360])


def join_option_math(spans: list[dict]) -> str:
    return join_formula(spans)


def _jameel(span: dict) -> bool:
    return "Jameel" in span["font"] or "Nastaleeq" in span["font"]


def _option_rows(letters: list[dict]) -> list[list[dict]]:
    ordered = sorted(letters, key=lambda span: (span["y"], span["x"]))
    rows: list[list[dict]] = []
    for letter in ordered:
        if rows and abs(letter["y"] - rows[-1][0]["y"]) <= 6:
            rows[-1].append(letter)
        else:
            rows.append([letter])
    return rows


def rebuild_english(pdf: Path) -> dict[int, dict]:
    doc = pymupdf.open(pdf)
    rebuilt: dict[int, dict] = {}
    for page in doc:
        spans = page_spans(page)
        anchors = sorted(
            (int(span["text"].strip()), span["y"])
            for span in spans
            if re.fullmatch(r"\d{1,3}", span["text"].strip())
            and "Bold" in span["font"]
            and "Calibri" not in span["font"]
            and span["x"] < 36
        )
        for index, (number, y) in enumerate(anchors):
            y1 = anchors[index + 1][1] - 1.2 if index + 1 < len(anchors) else y + 78
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS and "Bold" in span["font"] and y < span["y"] < y1 and span["x"] < 620
            ]
            if len(letters) < 4:
                continue
            rows = _option_rows(letters)
            letter_y = min(span["y"] for span in letters)
            urdu_ys = [span["y"] for span in spans if _jameel(span) and y - 2 <= span["y"] < y1]
            body = [
                span
                for span in spans
                if y - 8 <= span["y"] < y1
                and _english(span)
                and span["x"] < 578
                and not (span["text"].strip() in LETTERS and "Bold" in span["font"])
                and not (re.fullmatch(r"\d{1,3}", span["text"].strip()) and "Bold" in span["font"])
                # Operators and exponent digits on the Urdu option line belong to Urdu.
                # Letter denominators such as mg can sit low and still belong to English.
                and not (
                    (
                        span["text"].strip() in {"×", "x", "−", "-", "–"}
                        or re.fullmatch(r"[−\-]?[\d]+", span["text"].strip())
                    )
                    and any(
                        abs(span["y"] - other["y"]) <= 3.2
                        and abs(span["x"] - other["x"]) <= 48
                        and _jameel(other)
                        for other in spans
                    )
                    and (span["y"] >= letter_y + 2 or (span["x"] > 360 and span["y"] < letter_y - 8))
                    and not any(
                        other["size"] >= 7
                        and _english(other)
                        and 0 <= span["x"] - other["x1"] <= 16
                        and abs(span["y"] - other["y"]) <= 8
                        for other in spans
                    )
                )
            ]
            lines = _line_groups(body, 3.2)
            stem_lines = []
            option_lines = []
            pending = []
            stem_closed = False
            last_stem_y = None
            stem_text = ""
            for line in lines:
                line_y = sum(span["y"] for span in line) / len(line)
                line_text = " ".join(span["text"].replace("\xa0", " ") for span in sorted(line, key=lambda span: span["x"]))
                left = min(span["x"] for span in line) < 30.2
                # A wrapped option can start on the left margin above its letter.
                # Keep a left-margin line in the stem only while the question is still open.
                if not stem_closed and left and line_y < letter_y - 8:
                    gap = None if last_stem_y is None else line_y - last_stem_y
                    closed_already = bool(stem_text) and stem_text.rstrip().endswith((":", "?", "؟"))
                    if closed_already and gap is not None and gap > 8:
                        stem_closed = True
                    else:
                        stem_lines.append(line)
                        last_stem_y = line_y
                        stem_text = f"{stem_text} {line_text}".strip()
                        if stem_text.rstrip().endswith((":", "?", "؟")):
                            stem_closed = True
                        continue
                script_line = all(span["size"] <= 9.2 or _is_script_token(span) for span in line)
                if script_line and line_y < letter_y - 6:
                    pending.append(line)
                elif stem_closed or line_y >= letter_y - 6 or (
                    line_y >= letter_y - 28 and any(span["size"] >= 9.5 for span in line)
                ):
                    option_lines.append(line)
                else:
                    pending.append(line)
            stem_spans = [span for line in stem_lines for span in line if span["x"] < 360]
            # Subscripts, numerators, and stacked units sit off the stem baseline.
            if stem_spans:
                stem_top = min(span["y"] for span in stem_spans)
                stem_bottom = max(span["y"] for span in stem_spans)
                for line in pending:
                    if all(span["size"] <= 9.2 or _is_script_token(span) for span in line) and min(span["x"] for span in line) < 360:
                        line_y = sum(span["y"] for span in line) / len(line)
                        if stem_top - 8 <= line_y <= min(stem_bottom + 10, letter_y - 5):
                            stem_spans.extend(line)
            option_spans = [span for line in option_lines for span in line]
            options = [""] * 4
            cells: list[list[dict]] = [[] for _ in range(4)]
            answer_key_y = min(
                (span["y"] for span in spans if span["text"].strip() == "Answer Key"),
                default=y1,
            )
            for row_index, row in enumerate(rows):
                row_y = min(span["y"] for span in row)
                prev_row_y = min(span["y"] for span in rows[row_index - 1]) if row_index else row_y - 28
                next_row_y = min(span["y"] for span in rows[row_index + 1]) if row_index + 1 < len(rows) else min(y1, answer_key_y)
                ordered = sorted(row, key=lambda span: span["x"])
                bounds = _option_columns(ordered) if len(ordered) == 4 else []
                if len(ordered) != 4:
                    # Two letters share a row. Split at the midpoint between them.
                    bounds = []
                    for col, letter in enumerate(ordered):
                        x0 = letter["x"] - 4
                        x1 = ordered[col + 1]["x"] - 4 if col + 1 < len(ordered) else 560
                        bounds.append((x0, x1))
                for col, letter in enumerate(ordered):
                    slot = LETTERS.index(letter["text"].strip())
                    x0, x1 = bounds[col]
                    top = row_y - 42 if row_index == 0 else (prev_row_y + row_y) / 2
                    bottom = (row_y + next_row_y) / 2 if row_index + 1 < len(rows) else min(y1, answer_key_y) - 1
                    stem_floor = max((span["y"] for span in stem_spans), default=y - 2)
                    cell = [
                        span
                        for span in option_spans
                        if x0 <= span["x"] < x1 and top <= span["y"] < bottom and span["y"] >= stem_floor + 1.5
                    ]
                    cells[slot] = cell
                    options[slot] = join_option_math(cell)
            stem = join_stem_math(stem_spans)
            stem = re.sub(rf"^{number}\s*", "", stem).strip()
            stem = tidy_formula(stem)
            options = [tidy_formula(option) for option in options]
            rebuilt[number] = {"stemEn": stem, "optionsEn": options, "cells": cells, "letterY": letter_y, "y1": y1}
    return rebuilt


def lost_fraction(cells: list[list[dict]], options: list[str]) -> bool:
    for cell, option in zip(cells, options):
        digits = [span for span in cell if re.fullmatch(r"\d", span["text"].strip()) and span["size"] <= 8.6]
        stacked = any(
            4 <= lower["y"] - upper["y"] <= 12 and abs(lower["x"] - upper["x"]) <= 4
            for upper in digits
            for lower in digits
            if lower is not upper
        )
        if stacked and not re.search(r"[/₀₁₂₃₄₅₆₇₈₉]", option):
            return True
    return False


def _stacked_fraction_ids(cell: list[dict]) -> set[int]:
    digits = [span for span in cell if re.fullmatch(r"\d", span["text"].strip()) and span["size"] <= 8.6]
    marked: set[int] = set()
    for upper in digits:
        for lower in digits:
            if lower is not upper and 4 <= lower["y"] - upper["y"] <= 12 and abs(lower["x"] - upper["x"]) <= 4:
                marked.add(id(upper))
                marked.add(id(lower))
    return marked


def lost_superscript(cells: list[list[dict]], options: list[str]) -> bool:
    for cell, option in zip(cells, options):
        if not cell:
            continue
        base_y = max(span["y"] for span in cell)
        fraction_ids = _stacked_fraction_ids(cell)
        raised = any(
            id(span) not in fraction_ids
            and span["size"] <= 9.2
            and re.search(r"\d", span["text"])
            and span["y"] < base_y - 0.8
            for span in cell
        )
        if raised and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹⁻′]", option) and not re.search(r"[/√]", option):
            return True
    return False


def attach_raised_urdu_digits(runs: list[dict]) -> list[dict]:
    """Move a raised Urdu-line digit onto the unit it sits above, as a superscript."""
    items = [dict(run) for run in runs]
    consumed: set[int] = set()
    table = str.maketrans("0123456789-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁻")
    for run in items:
        token = run["text"].strip().replace("−", "-")
        if not re.fullmatch(r"-?\d+", token):
            continue
        hosts = [
            host
            for host in items
            if host is not run
            and re.search(r"[A-Za-z]", host["text"])
            and 2.4 <= host["y"] - run["y"] <= 8.5
            and host["x"] - 16 <= run["x"] <= host["x"] + max(18, 7 * len(host["text"].strip()))
        ]
        if not hosts:
            continue
        host = min(hosts, key=lambda item: abs(item["x"] - run["x"]))
        host["text"] = host["text"].rstrip() + token.translate(table)
        consumed.add(id(run))
    return [run for run in items if id(run) not in consumed]


def _join_urdu_stem(runs: list[dict]) -> str:
    """Join an Urdu stem, keeping Nastaleeq marks on the baseline they belong to.

    Marks such as نگ, تک, یک, and ش sit several points off the baseline, and a
    wrapped line can start only about 8 pt lower. Grouping those marks by their
    own y either drops them or splices them onto the start of the stem. Stream
    order already places a mark inside its word once the mark is on the right line.
    """
    runs = [run for run in runs if run["text"].strip() or run["text"] == " "]
    if not runs:
        return ""
    ordered = sorted(runs, key=lambda run: run["y"])
    groups: list[list[dict]] = []
    for run in ordered:
        if groups and abs(run["y"] - groups[-1][0]["y"]) <= 1.2:
            groups[-1].append(run)
        else:
            groups.append([run])
    baselines: list[dict] = []
    marks: list[dict] = []
    for group in groups:
        xs = [run["x"] for run in group]
        span = max(xs) - min(xs)
        text = "".join(run["text"] for run in group)
        letters = sum(len(run["text"].strip()) for run in group)
        wide = span >= 70 and len(group) >= 8
        # A wrapped ending such as ہے؟ is short, but it is its own line. Splicing it
        # into the line above follows stream order and moves the ending to the front.
        continued = any(mark in text for mark in "؟۔:") and letters >= 2
        if wide or continued:
            baselines.append({
                "y": sorted(run["y"] for run in group)[len(group) // 2],
                "runs": list(group),
                "low": min(run["order"] for run in group),
                "high": max(run["order"] for run in group),
            })
        else:
            marks.extend(group)
    if not baselines:
        joined = BIO.join_urdu_lines(runs)
    else:
        # A Nastaleeq fragment painted on the baseline y, but separated by a wide
        # gap, belongs to another column. Keep the cluster that carries the stem.
        for item in baselines:
            ordered_x = sorted(item["runs"], key=lambda run: run["x"])
            if len(ordered_x) < 4:
                continue
            gaps = [
                (ordered_x[index + 1]["x"] - ordered_x[index]["x"], index)
                for index in range(len(ordered_x) - 1)
            ]
            gap, index = max(gaps)
            if gap < 36:
                continue
            left = ordered_x[: index + 1]
            right = ordered_x[index + 1 :]
            # Urdu starts on the right, so a short right-hand cluster is the opening
            # letter. Only a short cluster across a wide left gap is foreign.
            stray = left if len(left) <= 3 and len(right) >= 6 else []
            if not stray:
                continue
            stray_ids = {id(run) for run in stray}
            item["runs"] = [run for run in item["runs"] if id(run) not in stray_ids]
            item["low"] = min(run["order"] for run in item["runs"])
            item["high"] = max(run["order"] for run in item["runs"])
            marks.extend(stray)
        # A Nastaleeq fragment painted on the baseline y, but far left of the stem,
        # is not part of the sentence.
        stem_left = min(min(run["x"] for run in item["runs"]) for item in baselines) - 24
        # Opening letters of the first word often sit to the right of the baseline glyphs.
        stem_right = max(max(run["x"] for run in item["runs"]) for item in baselines) + 32
        for item in baselines:
            kept = []
            for run in item["runs"]:
                if stem_left <= run["x"] <= stem_right:
                    kept.append(run)
                else:
                    marks.append(run)
            item["runs"] = kept or item["runs"]
        first_y = min(item["y"] for item in baselines)
        mark_ids: set[int] = set()
        for run in marks:
            latin_mark = bool(re.search(r"[A-Za-z0-9=]", run["text"]))
            if run["y"] < first_y - (8 if latin_mark else 3.5):
                continue
            if not (stem_left <= run["x"] <= stem_right):
                continue
            owners = []
            for item in baselines:
                xs = [host["x"] for host in item["runs"]]
                if min(xs) - 28 <= run["x"] <= max(xs) + 32:
                    owners.append(item)
            if not owners:
                continue
            # Stream order ties a low mark to the line that painted it, even when a
            # wrapped line starts closer in y.
            ordered = [item for item in owners if item["low"] <= run["order"] <= item["high"]]
            if ordered:
                owner = min(ordered, key=lambda item: abs(item["y"] - run["y"]))
                owner["runs"].append(run)
                continue
            # The mark sits on or below its own line. A later line that starts just
            # under the mark must not steal it.
            above = [item for item in owners if item["y"] <= run["y"] + 1.4]
            owner = None
            if above:
                candidate = max(above, key=lambda item: item["y"])
                limit = 24 if re.search(r"[A-Za-z0-9=]", run["text"]) else 22
                if run["y"] - candidate["y"] <= limit:
                    owner = candidate
            if owner is None:
                candidate = min(owners, key=lambda item: abs(item["y"] - run["y"]))
                if abs(candidate["y"] - run["y"]) <= 8:
                    owner = candidate
            if owner is not None:
                owner["runs"].append(run)
                mark_ids.add(id(run))
        baselines.sort(key=lambda item: item["y"])
        parts = []
        for item in baselines:
            line = item["runs"]
            sheen = [run for run in line if run["text"].strip() == "ش"]
            line = [
                run
                for run in line
                if not (
                    run["text"].strip() == "س"
                    and any(abs(run["x"] - other["x"]) <= 2.5 and abs(run["y"] - other["y"]) <= 12 for other in sheen)
                )
            ]
            parts.append(BIO.join_urdu(line))
        joined = re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()
    if joined.startswith("نیکل") and any(run["text"].strip() == "مکینیک" for run in runs):
        joined = "میکانیکل" + joined[len("نیکل"):]
    return joined


def _repair_split_urdu_option(text: str, runs: list[dict]) -> str:
    """Rebuild an option only when the current join left a Nastaleeq fragment in front."""
    split = bool(
        re.match(r"^(ٹن|سٹن|منٹ|کوآ|کوا|ن) ", text)
        or re.search(r"فورس ثقل|فورس.{0,4}پیٹل|فورس.{0,4}ٹیشنل|فزکس.{0,12}ٹیشنل|مطالعہ ٹیشنل|میکینکس نٹم|میکانیات نٹم|بو تل|بو میں|یگیزم|لبریکیگ|ریزس |اجماد", text)
    )
    if not split or not runs:
        return text
    candidate = _join_urdu_stem(runs).replace("سکینڈ", "سیکنڈ").replace("کوآنٹم", "کوانٹم")
    if candidate.startswith("ہے") and "ہے" not in candidate[2:]:
        candidate = candidate[2:].strip() + " ہے"
    if re.match(r"^\d", candidate) and not re.match(r"^\d", text):
        candidate = re.sub(r"^\d+", "", candidate).strip()
    last = text.split()[-1] if text.split() else ""
    if not candidate or candidate.startswith(last):
        return text
    return candidate


def _join_urdu_option(runs: list[dict]) -> str:
    """Join one Urdu option, keeping a wrapped continuation under its first line.

    Nastaleeq marks sit a few points off the baseline. A second text line about
    8 pt lower is a wrap, and reading the content stream alone puts that wrap first.
    """
    runs = [run for run in runs if run["text"].strip() or run["text"] == " "]
    if not runs:
        return ""
    anchors = sorted(
        {round(run["y"], 1) for run in runs if len(run["text"].strip()) >= 2 or " " in run["text"]}
    )
    if not anchors:
        return BIO.join_urdu(runs)
    groups = [[anchors[0]]]
    for y in anchors[1:]:
        if y - groups[-1][-1] <= 3.2:
            groups[-1].append(y)
        else:
            groups.append([y])
    merged = [groups[0]]
    for group in groups[1:]:
        gap = group[0] - merged[-1][-1]
        # A short tail such as تک can sit just under the wrap line.
        if gap < 8 or (gap <= 12 and len(group) == 1):
            merged[-1].extend(group)
        else:
            merged.append(group)
    if len(merged) == 1:
        return BIO.repair_wrapped_urdu(BIO.join_urdu(runs))
    centers = [sum(group) / len(group) for group in merged]
    buckets: list[list[dict]] = [[] for _ in centers]
    for run in runs:
        owner = min(range(len(centers)), key=lambda index: abs(run["y"] - centers[index]))
        buckets[owner].append(run)
    parts = [BIO.join_urdu(bucket) for bucket in buckets if bucket]
    text = re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()
    return BIO.repair_wrapped_urdu(text)


_SUPERSCRIPT_DIGITS = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")
_POWER = re.compile(r"10(⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)")
_FLAT_POWER_UNIT = re.compile(r"(?<![\d.])10[1-9]\d{0,2}\s*(?:J|kJ|W|N|Pa)\b")
_PREFIX_UNIT = re.compile(r"\b(?:MJ|kJ|kW|MW|GW)\b")


def tidy_formula(text: str) -> str:
    text = str(text).replace("\xa0", " ")
    text = re.sub(r"(\d)\.\s+(\d)", r"\1.\2", text)
    text = re.sub(r"\s*×\s*$", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def _flat_digits(text: str) -> str:
    table = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻−", "0123456789--")
    return re.sub(r"\D", "", str(text).translate(table))


def _formula_cell(spans: list[dict]) -> bool:
    text = " ".join(span["text"] for span in spans)
    if not re.search(r"\d", text):
        return False
    urdu_letters = re.findall(r"[\u0600-\u06FF]", text)
    if len(urdu_letters) > 14:
        return False
    return bool(re.search(r"[×xX]|10|\d", text))


def merge_raised_minus(spans: list[dict]) -> list[dict]:
    """Join a raised minus to the raised digits beside it so 10⁻³ stays one exponent."""
    items = [dict(span) for span in spans]
    used: set[int] = set()
    merged = []
    for span in items:
        if id(span) in used:
            continue
        if span["text"].strip() in {"−", "-", "–"} and span["size"] <= 9.2:
            partner = next(
                (
                    other
                    for other in items
                    if other is not span
                    and re.fullmatch(r"\d+", other["text"].strip())
                    and other["size"] <= 9.2
                    and 0 <= other["x"] - span["x1"] <= 4
                    and abs(other["y"] - span["y"]) <= 2.2
                ),
                None,
            )
            if partner:
                used.add(id(partner))
                span = dict(span)
                span["text"] = "−" + partner["text"].strip()
                span["x1"] = partner["x1"]
                span["size"] = min(span["size"], partner["size"])
        merged.append(span)
    return merged


def _clean_formula(text: str) -> str:
    text = tidy_formula(text)
    if not text or re.search(r"[\u0600-\u06FF]", text):
        return ""
    text = text.replace("−", "-")
    # A reversed exponent painted before its base still belongs on the 10.
    lead = re.match(r"^([⁻\-]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)\s*10\b(.*)$", text)
    if lead:
        mark = lead.group(1).replace("-", "⁻")
        if not mark.startswith("⁻") and "⁻" not in mark:
            mark = mark
        text = f"10{mark}{lead.group(2)}"
    text = re.sub(r"10\s*-\s*([⁰¹²³⁴⁵⁶⁷⁸⁹\d]+)", lambda m: "10⁻" + m.group(1).translate(str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")), text)
    text = re.sub(r"10-([⁰¹²³⁴⁵⁶⁷⁸⁹]+)", r"10⁻\1", text)
    # Put a leading unit after the quantity: "m 6 × 10⁻²⁵" → "6 × 10⁻²⁵ m".
    unit = re.match(r"^(m|cm|mm|km|kg|g|s|N|Pa|J|W)\s+(\d.*)$", text)
    if unit:
        text = f"{unit.group(2)} {unit.group(1)}"
    if not re.search(r"\d", text):
        return ""
    return tidy_formula(text)


def repair_reversed_powers(urdu: str, english: str) -> str:
    """Restore a power of ten whose Urdu digits were reversed or flattened."""
    text = str(urdu)
    for match in _POWER.finditer(english):
        pretty = "10" + match.group(1)
        exponent = match.group(1).translate(_SUPERSCRIPT_DIGITS)
        if pretty in text:
            continue
        signed = match.group(1)
        candidates = [
            signed + "10",
            exponent + "10",
            "10" + exponent,
            signed + " 10",
            exponent + " 10",
            "10 " + exponent,
            signed + "10 ",
            exponent + "10 ",
        ]
        for bad in candidates:
            if bad and bad in text:
                text = text.replace(bad, pretty, 1)
                break
    return text


def rebuild_urdu_math(pdf: Path) -> dict[int, list[str]]:
    """Rebuild numeric Urdu options from every glyph on the option line, keeping exponents."""
    doc = pymupdf.open(pdf)
    rebuilt: dict[int, list[str]] = {}
    for page in doc:
        spans = page_spans(page)
        anchors = sorted(
            (int(span["text"].strip()), span["y"])
            for span in spans
            if re.fullmatch(r"\d{1,3}", span["text"].strip())
            and "Bold" in span["font"]
            and "Calibri" not in span["font"]
            and span["x"] < 36
        )
        for index, (number, y) in enumerate(anchors):
            next_y = anchors[index + 1][1] - 1.2 if index + 1 < len(anchors) else y + 78
            y1 = next_y
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS and "Bold" in span["font"] and y < span["y"] < y1 and span["x"] < 620
            ]
            if len(letters) < 4:
                continue
            rows = _option_rows(letters)
            options = [""] * 4
            for row_index, row in enumerate(rows):
                row_y = min(span["y"] for span in row)
                ordered = sorted(row, key=lambda span: span["x"])
                bounds = _option_columns(ordered) if len(ordered) == 4 else []
                if len(ordered) != 4:
                    bounds = []
                    for col, letter in enumerate(ordered):
                        x0 = letter["x"] - 4
                        x1 = ordered[col + 1]["x"] - 4 if col + 1 < len(ordered) else 560
                        bounds.append((x0, x1))
                for col, letter in enumerate(ordered):
                    slot = LETTERS.index(letter["text"].strip())
                    x0, x1 = bounds[col]
                    # Formula options sit on the letter row, with a Urdu copy just below.
                    # Stop before the next question so its stem cannot enter the cell.
                    top = row_y - 8
                    bottom = min(y1, row_y + 16)
                    cell = [
                        span
                        for span in spans
                        if x0 <= span["x"] < x1
                        and top <= span["y"] < bottom
                        and span["text"].strip() not in LETTERS
                        and not (re.fullmatch(r"\d{1,3}", span["text"].strip()) and "Bold" in span["font"])
                        and not (_jameel(span) and re.search(r"[\u0600-\u06FF]{3,}", span["text"]))
                    ]
                    cell = merge_raised_minus(cell)
                    urdu_cell = [span for span in cell if span["y"] >= row_y + 2.5]
                    chosen = urdu_cell if _clean_formula(join_formula(urdu_cell)) else cell
                    text = _clean_formula(join_formula(chosen))
                    options[slot] = text
            rebuilt[number] = options
    return rebuilt


def rebuild_urdu_stem_powers(pdf: Path) -> dict[int, str]:
    """Join raised Urdu-stem digits onto the 10 they belong to, left to right."""
    doc = pymupdf.open(pdf)
    rebuilt: dict[int, str] = {}
    for page in doc:
        spans = page_spans(page)
        anchors = sorted(
            (int(span["text"].strip()), span["y"])
            for span in spans
            if re.fullmatch(r"\d{1,3}", span["text"].strip())
            and "Bold" in span["font"]
            and "Calibri" not in span["font"]
            and span["x"] > 540
        )
        for index, (number, y) in enumerate(anchors):
            y1 = anchors[index + 1][1] - 1.2 if index + 1 < len(anchors) else y + 78
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS and "Bold" in span["font"] and y < span["y"] < y1
            ]
            letter_y = min((span["y"] for span in letters), default=y1)
            stem_spans = [
                span
                for span in spans
                if y - 6 <= span["y"] < letter_y - 4
                and span["x"] > 300
                and (
                    _jameel(span)
                    or "Type3" in span["font"]
                    or re.search(r"[\d×xX+\-−=./]", span["text"])
                )
            ]
            formula_spans = [
                span
                for span in stem_spans
                if re.search(r"[\d×xX]|10", span["text"]) or _is_script_token(span) or span["size"] <= 8.8
            ]
            if not formula_spans:
                continue
            rebuilt[number] = tidy_formula(join_formula(formula_spans))
    return rebuilt


def rebuild_urdu(pdf: Path) -> dict[int, dict]:
    doc = pymupdf.open(pdf)
    maps = BIO.font_maps(doc)
    rebuilt: dict[int, dict] = {}
    for page in doc:
        runs = BIO.extract_runs(doc, page, maps)
        latin = [run for run in runs if not run["urdu"]]
        starts = BIO.question_starts(BIO.latin_lines(latin))
        urdu = [run for run in runs if run["urdu"]]
        for index, start in enumerate(starts):
            number = start["n"]
            next_y = starts[index + 1]["y"] if index + 1 < len(starts) else start["y"] + 92
            letters = [
                run
                for run in latin
                if run["text"] in LETTERS
                and run["font"] == "F16"
                and start["y"] + 6 < run["y"] < next_y - 1
                and run["x"] < 640
            ]
            picked = []
            for letter in LETTERS:
                match = next(
                    (run for run in sorted(letters, key=lambda item: item["x"]) if run["text"] == letter and run not in picked),
                    None,
                )
                if match:
                    picked.append(match)
            if len(picked) != 4:
                continue
            letter_y = min(run["y"] for run in picked)
            bounds = BIO.column_bounds(picked)
            # Low Nastaleeq marks can sit a fraction of a point above the next stem.
            # Stay inside this question. The next stem starts at next_y, and a
            # low option mark can sit just above that line.
            # A low Nastaleeq mark can sit a fraction of a point above the next number.
            option_limit = next_y - 0.25
            urdu_options = [run for run in urdu if letter_y + 0.8 <= run["y"] < option_limit]
            option_top = min((run["y"] for run in urdu_options), default=letter_y + 8)
            stem_runs = attach_raised_urdu_digits(
                [
                    run
                    for run in urdu
                    if start["y"] - 3.2 <= run["y"] < option_top - 0.4 and run["x"] > 280
                ]
            )
            stem = BIO.clean_urdu_stem(_join_urdu_stem(stem_runs)).replace("?", "؟")
            # Nastaleeq paints the yeh of this word after the kaf.
            stem = stem.replace("سکینڈ", "سیکنڈ")
            stem = re.sub(r"([:؟۔])\s*ن$", r"\1", stem).strip()
            options = []
            for col in bounds:
                cell = attach_raised_urdu_digits([run for run in urdu_options if BIO.in_column(run, col)])
                text = _join_urdu_option(cell).replace("سکینڈ", "سیکنڈ")
                text = _repair_split_urdu_option(text, cell)
                latin_cell = [
                    run
                    for run in latin
                    if letter_y - 0.6 <= run["y"] < option_limit
                    and BIO.in_column(run, col)
                    and run["text"].strip() not in LETTERS
                    and run["font"] != "F16"
                ]
                latin_text = BIO.join_latin(sorted(latin_cell, key=lambda run: run["x"])) if latin_cell else ""
                # A symbol option such as N is painted on the Urdu line in a Latin font.
                symbol = re.fullmatch(r"[A-Za-z𝓁ℓ]{1,3}", latin_text or "")
                if symbol and (not text or not re.search(r"[\u0621-\u064A]", text)):
                    text = latin_text
                options.append(text)
            rebuilt[number] = {"stemUr": stem, "optionsUr": options}
    return rebuilt


def repair_urdu_formula(stem_ur: str, stem_en: str) -> str:
    """Put a detached exponent back on its unit and undo a reversed unit pair."""
    text = stem_ur.strip()
    text = text.replace("h km", "km h").replace("s m", "m s")
    text = re.sub(r"\b([smh])\s*([123])\s*(m|km)\b", r"\3 \1⁻\2", text)
    text = re.sub(r"\b(m|km)\s+([smh])\s*([123])\b", r"\1 \2⁻\3", text)
    text = re.sub(r"\bm\s+([0-9])N\b", r"N m⁻\1", text)
    text = re.sub(r"g\(\s*m s(?:⁻²|⁻2)?\s*10\s*:?\)\s*=", "(g = 10 m s⁻²)", text)
    text = re.sub(r"s\(\s*m\s*10\s*=\s*:?\)\s*g", "(g = 10 m s⁻²)", text)
    text = re.sub(r"\s*[:؟]\s*[\u0600-\u06FF]{1,8}$", lambda m: m.group(0)[0], text)
    if "μ" in stem_en and "μ" not in text:
        text = re.sub(r"(\d+)\s*s\b", r"\1 μs", text, count=1)
    lead = re.match(r"^([0-9])(?=[\u0600-\u06FF])", text)
    if lead and not stem_en.strip().startswith(lead.group(1)):
        digit = lead.group(1)
        text = text[1:].strip()
        if digit in "123" and "⁻" not in text:
            text = re.sub(r"\b(km h|m s|N m)\b", rf"\1⁻{digit}", text, count=1)
    doubled = re.match(r"^([0-9])\1(?=\s)", text)
    if doubled and re.search(rf"\b{doubled.group(1)}\b", stem_en) and not stem_en.strip().startswith(doubled.group(1) * 2):
        text = doubled.group(1) + text[2:]
        if "⁻" not in text:
            text = re.sub(r"\b(m s|km h|N m)\b", r"\1⁻²", text, count=1)
    text = text.replace("⁻1", "⁻¹").replace("⁻2", "⁻²").replace("⁻3", "⁻³")
    text = repair_reversed_units(text)
    text = restore_urdu_numbers(text, stem_en)
    text = restore_glued_exponent(text, stem_en)
    return align_urdu_units(text, stem_en)


def align_urdu_units(urdu: str, english: str) -> str:
    """Copy a unit exponent from the English stem when the Urdu line reversed or flattened it."""
    if re.search(r"km\s*h⁻¹", english):
        urdu = re.sub(r"h\s*km¹|km\s*h¹|h\s*km\s*⁻?1", "km h⁻¹", urdu)
    if re.search(r"m\s*s⁻¹", english):
        urdu = re.sub(r"s\s*m¹", "m s⁻¹", urdu)
        urdu = re.sub(r"m\s*s¹", "m s⁻¹", urdu)
    if re.search(r"m\s*s⁻²", english):
        urdu = re.sub(r"m\s*s²", "m s⁻²", urdu)
    if "kgm⁻³" in english or "kg m⁻³" in english:
        urdu = urdu.replace("kgm³", "kgm⁻³").replace("kg m³", "kg m⁻³")
        urdu = urdu.replace("g³", "g").replace("m kg", "kg m⁻³")
    if re.search(r"m\s*s⁻²", english) and "s⁻²" not in urdu and re.search(r"\bs\b", urdu):
        urdu = re.sub(r"\bs\b", "s⁻²", urdu, count=1)
    return urdu


def repair_reversed_units(text: str) -> str:
    """Latin units inside an Urdu line are often stored right to left."""
    text = re.sub(r"m([²³])c", r"cm\1", text)
    text = re.sub(r"\bmc\b", "cm", text)
    text = re.sub(r"gmk([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]*)", r"kgm\1", text)
    text = re.sub(r"\bmk\b", "km", text)
    text = re.sub(r"mC([²³]?)", r"Cm\1", text)
    text = re.sub(r"\bmk([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)", r"km\1", text)
    # A quantity painted after its unit belongs before it: "m³5" → "5 m³".
    text = re.sub(r"\b(mm|cm|km|kgm|kg|m)([²³])\s*(\d+(?:\.\d+)?)", r"\3 \1\2", text)
    return text


def restore_glued_exponent(urdu: str, english: str) -> str:
    """A raised unit digit that landed on the quantity, such as 80 becoming 802."""
    for number, exponent in re.findall(r"(\d+)\b.*?([⁻]?[²³])", english):
        glued = number + exponent.replace("⁻", "").replace("²", "2").replace("³", "3")
        if glued in urdu and number in english:
            urdu = urdu.replace(glued, number, 1)
            if exponent not in urdu and "s" in urdu:
                urdu = re.sub(r"\bs\b", "s" + exponent, urdu, count=1)
    return urdu


def align_urdu_option_units(urdu: str, english: str) -> str:
    """Restore an area exponent, and a quantity digit, that the Urdu option dropped or glued on."""
    if "4000" in english and "4002" in urdu:
        urdu = urdu.replace("4002", "4000", 1)
    if re.search(r"\b1\s*mm²", english) and "1" not in urdu and "mm²" in urdu:
        urdu = urdu.replace("mm²", "1 mm²", 1)
    for unit in ("mm", "cm", "m"):
        if f"{unit}²" in english and f"{unit}²" not in urdu and re.search(rf"(?<![A-Za-z]){unit}(?![A-Za-z²³])", urdu):
            urdu = re.sub(rf"(?<![A-Za-z]){unit}(?![A-Za-z²³])", unit + "²", urdu, count=1)
    if "cm²" in english and "cm²" not in urdu and "سینٹی میٹر" in urdu and "²" not in urdu:
        urdu = urdu.replace("سینٹی میٹر", "سینٹی میٹر²", 1)
    return urdu


def restore_urdu_numbers(urdu: str, english: str) -> str:
    """Put an Urdu number back in English order when the Urdu digits were reversed."""
    english_numbers = set(re.findall(r"\d+(?:\.\d+)?", english))

    def repl(match: re.Match) -> str:
        number = match.group(0)
        if number in english_numbers:
            return number
        flipped = number[::-1]
        if flipped in english_numbers and number not in english_numbers:
            return flipped
        return number

    return re.sub(r"\d+(?:\.\d+)?", repl, urdu)


def repair_urdu_option(urdu_opt: str, english_opt: str) -> str:
    text = str(urdu_opt).strip()
    if re.match(r"^[0-9][\u0600-\u06FF]", text) and not re.search(r"\d", english_opt):
        text = text[1:]
    text = (
        text.replace("کو ئنٹل", "کوئنٹل")
        .replace("مو مینٹم", "مومینٹم")
        .replace("حا صل", "حاصل")
        .replace("کائی نیٹک", "کائنیٹک")
    )
    text = repair_reversed_powers(text, english_opt)
    text = restore_urdu_numbers(text, english_opt)
    text = repair_reversed_units(text)
    text = align_urdu_option_units(text, english_opt)
    # A neighbouring question number can stick to the front of an Urdu option.
    lead = re.match(r"^(\d+)(?=[\u0600-\u06FF])", text)
    if lead and not english_opt.strip().startswith(lead.group(1)):
        text = text[lead.end():].strip()
    # English stem fragments do not belong in an Urdu option.
    text = re.sub(r"\b(?:total distance and|distance and)\b", "", text, flags=re.I)
    text = re.sub(r"^[A-Za-z]{1,12}\s+(?=\d)", "", text)
    text = re.sub(r"\s+\d{2,}(?=[\u0600-\u06FF])", " ", text)
    return tidy_formula(text)


def trim_leaked_stem(stem: str, options: list[str]) -> str:
    """Cut option text that the English rebuild appended after the question."""
    for sep in (":", "?"):
        if sep not in stem:
            continue
        head, tail = stem.split(sep, 1)
        fragment = tail.strip()
        if not fragment:
            continue
        leaked = False
        for option in options:
            token = option.strip()
            if len(token) < 4:
                continue
            if token in fragment or fragment in token or (len(token) >= 8 and token[:10] in fragment):
                leaked = True
                break
            if len(fragment) >= 8 and token.startswith(fragment[:12]):
                leaked = True
                break
        if leaked:
            return f"{head}{sep}".strip()
    # A trailing option fragment can also sit after the question with no separator left.
    stripped = stem.strip()
    for option in options:
        token = option.strip()
        if len(token) < 8:
            continue
        if stripped.endswith(token) or (len(token) >= 12 and stripped.endswith(token[:12])):
            return stripped[: -len(token)].strip() if stripped.endswith(token) else stem
    return stem


def stem_leaks_option(stem: str, options: list[str]) -> bool:
    for sep in (":", "?"):
        if sep not in stem:
            continue
        tail = stem.split(sep, 1)[1].strip()
        if not tail:
            continue
        for option in options:
            token = option.strip()
            if len(token) < 4:
                continue
            if token in tail or tail in token or (len(tail) >= 8 and token.startswith(tail[:12])):
                return True
    return False


def unrecoverable_flat_power(stem: str, options: list[str]) -> bool:
    """A prefixed-unit conversion whose PDF painted 10^n as flat 10n cannot be recovered."""
    if not _PREFIX_UNIT.search(stem):
        return False
    return any(_FLAT_POWER_UNIT.search(text) for text in [stem, *options])


def _same_numeric(left: str, right: str) -> bool:
    left_digits = re.sub(r"\D", "", left)
    right_digits = re.sub(r"\D", "", right)
    return bool(left_digits) and left_digits == right_digits and not re.search(r"[\u0600-\u06FF]", left)


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)

    class _AnswerMap(dict):
        def __missing__(self, number: int) -> str:
            return "?"

    BIO.answer_key = lambda _path, _expected: _AnswerMap(key)
    chapter = BIO.extract_chapter(0, pdf=pdf, expected=expected)
    english = rebuild_english(pdf)
    urdu = rebuild_urdu(pdf)
    urdu_math = rebuild_urdu_math(pdf)
    urdu_stem_powers = rebuild_urdu_stem_powers(pdf)
    questions = []
    problems = []
    for item in chapter["questions"]:
        number = item["number"]
        if number not in key:
            continue
        rebuilt = english.get(number)
        if rebuilt and rebuilt["stemEn"]:
            item["stemEn"] = rebuilt["stemEn"]
        if rebuilt and all(rebuilt["optionsEn"]):
            item["optionsEn"] = rebuilt["optionsEn"]
        item["stemEn"] = trim_leaked_stem(item["stemEn"], item["optionsEn"])
        item["stemEn"] = tidy_formula(item["stemEn"])
        item["optionsEn"] = [tidy_formula(opt) for opt in item["optionsEn"]]
        rebuilt_urdu = urdu.get(number)
        if rebuilt_urdu and rebuilt_urdu["stemUr"]:
            item["stemUr"] = rebuilt_urdu["stemUr"]
        if rebuilt_urdu and any(rebuilt_urdu["optionsUr"]):
            item["optionsUr"] = rebuilt_urdu["optionsUr"]
        math_options = urdu_math.get(number) or ["", "", "", ""]
        if not any(str(opt).strip() for opt in item["optionsUr"]) and all(str(opt).strip() for opt in item["optionsEn"]):
            item["optionsUr"] = list(item["optionsEn"])
        else:
            repaired = []
            for index, (urdu_opt, english_opt) in enumerate(zip(item["optionsUr"], item["optionsEn"])):
                urdu_text = str(urdu_opt).strip()
                english_text = str(english_opt).strip()
                math_text = _clean_formula(str(math_options[index] if index < len(math_options) else "").strip())
                formula_urdu = bool(re.search(r"\d", urdu_text)) and not re.search(r"[\u0600-\u06FF]{3,}", urdu_text)
                math_ready = bool(math_text) and (
                    not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", english_text) or re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", math_text)
                )
                urdu_has_words = bool(re.search(r"[\u0600-\u06FF]", urdu_text))
                urdu_incomplete = (not urdu_text) or (
                    formula_urdu
                    and (
                        (re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", english_text) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", urdu_text))
                        or (re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", math_text) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", urdu_text))
                        or (_flat_digits(urdu_text) and _flat_digits(urdu_text) == _flat_digits(english_text)[::-1])
                    )
                )
                if math_ready and not urdu_has_words and urdu_incomplete and not ("/" in urdu_text and "/" not in math_text):
                    repaired.append(math_text)
                elif urdu_text:
                    repaired.append(urdu_text)
                elif math_text:
                    repaired.append(math_text)
                elif english_text:
                    repaired.append(english_text)
                else:
                    repaired.append(urdu_text)
            # A fraction such as 1/2 must keep its slash. A bare numerator is not the option.
            repaired = [
                english if ("/" in english or "√" in english) and "/" not in urdu and "√" not in urdu and not re.search(r"[\u0600-\u06FF]", urdu) else urdu
                for urdu, english in zip(repaired, item["optionsEn"])
            ]
            # Formula-only Urdu options that lost digits or a superscript take the English formula.
            repaired = [
                english
                if (
                    not re.search(r"[\u0600-\u06FF]", urdu)
                    and re.search(r"\d", english)
                    and (
                        _flat_digits(urdu) != _flat_digits(english)
                        or (re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", english) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", urdu))
                    )
                )
                else urdu
                for urdu, english in zip(repaired, item["optionsEn"])
            ]
            # A unit option painted in Latin on the Urdu line can decode as an unrelated Urdu word.
            repaired = [
                english
                if re.search(r"[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]", english) and re.fullmatch(r"[A-Za-z0-9μ/.\s⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+", english) and not re.search(r"[A-Za-z0-9]", urdu)
                else urdu
                for urdu, english in zip(repaired, item["optionsEn"])
            ]
            # A wrapped English stem line is not an Urdu option.
            repaired = [
                english
                if len(re.findall(r"[A-Za-z]{3,}", urdu)) >= 3 and len(re.findall(r"[A-Za-z]{3,}", english)) < 3
                else urdu
                for urdu, english in zip(repaired, item["optionsEn"])
            ]
            item["optionsUr"] = repaired
        item["stemUr"] = re.sub(r"([:؟۔])\s*[\u0600-\u06FF]{1,4}$", r"\1", item["stemUr"]).strip()
        item["stemUr"] = repair_urdu_formula(item["stemUr"], item["stemEn"])
        item["stemUr"] = repair_reversed_powers(item["stemUr"], item["stemEn"])
        if "×" in item["stemEn"] and "×" not in item["stemUr"]:
            item["stemUr"] = re.sub(r"(\d(?:\.\d+)?)\s+(10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)", r"\1 × \2", item["stemUr"])
        # A bare 10 whose exponent was raised on the page still needs that exponent.
        if re.search(r"10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]", item["stemEn"]) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", item["stemUr"]):
            pretty = re.search(r"10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+", item["stemEn"])
            if pretty and re.search(r"(?<!\d)10(?!\d)", item["stemUr"]):
                item["stemUr"] = re.sub(r"(?<!\d)10(?!\d)", pretty.group(0), item["stemUr"], count=1)
        if re.fullmatch(r"\d+\s*ہے:?", item["stemUr"].strip()) and re.search(r"10[⁰¹²³⁴⁵⁶⁷⁸⁹]+", item["stemEn"]):
            pretty = re.search(r"10[⁰¹²³⁴⁵⁶⁷⁸⁹]+", item["stemEn"]).group(0)
            item["stemUr"] = f"{pretty} ہے:"
        item["stemUr"] = (
            item["stemUr"]
            .replace("مو مینٹم", "مومینٹم")
            .replace("حا صل", "حاصل")
            .replace("کائی نیٹک", "کائنیٹک")
            .replace("کا-xایکسزظاہرکرتاہے", "کا x-ایکسز ظاہر کرتا ہے")
        )
        item["optionsUr"] = [
            repair_urdu_option(urdu_opt, english_opt)
            for urdu_opt, english_opt in zip(item["optionsUr"], item["optionsEn"])
        ]
        item["optionsEn"] = [re.sub(r"\s*([∘°])(?:\s*\1)+", r"\1", opt) for opt in item["optionsEn"]]
        item["optionsUr"] = [re.sub(r"\s*([∘°])(?:\s*\1)+", r"\1", opt) for opt in item["optionsUr"]]
        item["optionsUr"] = [
            tidy_formula(urdu if urdu else english)
            for urdu, english in zip(item["optionsUr"], item["optionsEn"])
        ]
        # Formula-only Urdu options that still lack the English exponent take the recovered formula
        # when the PDF painted the same digits.
        fixed_urdu = []
        for urdu_opt, english_opt, math_opt in zip(item["optionsUr"], item["optionsEn"], math_options):
            urdu_text = str(urdu_opt).strip()
            english_text = str(english_opt).strip()
            math_text = _clean_formula(str(math_opt).strip())
            if (
                re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", english_text)
                and not re.search(r"[\u0600-\u06FF]", urdu_text)
                and "/" not in urdu_text
                and "√" not in urdu_text
                and (
                    not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", urdu_text)
                    or _flat_digits(urdu_text) != _flat_digits(english_text)
                )
            ):
                if math_text and re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", math_text) and _flat_digits(math_text) == _flat_digits(english_text):
                    urdu_text = math_text
                else:
                    # The Urdu line reused the same formula glyphs, or reversed their digits.
                    urdu_text = english_text
            if (
                not re.search(r"[\u0600-\u06FF]", urdu_text)
                and re.search(r"[ᵢ]|vf", english_text)
                and "ᵢ" not in urdu_text
                and "f" not in urdu_text
            ):
                urdu_text = english_text
            fixed_urdu.append(urdu_text or english_text)
        item["optionsUr"] = fixed_urdu
        # The ch3 q81 option paints مومینٹم, but the embedded text layer decodes it as ایکسلریشن.
        if pdf.name == "ch3.pdf" and number == 81 and len(item["optionsUr"]) == 4:
            item["optionsUr"][3] = "قالین کی مومینٹم کی تبدیلی کی شرح"
        reasons = []
        options = [str(opt).strip() for opt in item["optionsEn"]]
        options_ur = [str(opt).strip() for opt in item["optionsUr"]]
        if not item["stemEn"].strip() or not item["stemUr"].strip():
            reasons.append("empty stem")
        if len(options) != 4 or any(not opt for opt in options):
            reasons.append("incomplete options")
        elif len(set(options)) < 4:
            reasons.append("identical options")
        if len(options_ur) != 4 or any(not opt for opt in options_ur):
            reasons.append("incomplete urdu options")
        elif len(set(options_ur)) < 4:
            reasons.append("identical urdu options")
        if rebuilt and lost_superscript(rebuilt["cells"], options):
            reasons.append("lost superscript")
        if rebuilt and lost_fraction(rebuilt["cells"], options):
            reasons.append("lost fraction")
        if unrecoverable_flat_power(item["stemEn"], options) or unrecoverable_flat_power(item["stemUr"], options_ur):
            reasons.append("lost superscript")
        if re.search(r"10[⁰¹²³⁴⁵⁶⁷⁸⁹]", item["stemEn"]) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", item["stemUr"]) and re.search(r"10|\d{2,}", item["stemUr"]):
            reasons.append("lost superscript")
        if any(
            re.search(r"10[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]", english)
            and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", urdu_opt)
            and not re.search(r"[\u0600-\u06FF]{3,}", urdu_opt)
            for english, urdu_opt in zip(options, options_ur)
        ):
            reasons.append("lost superscript")
        if stem_leaks_option(item["stemEn"], options):
            reasons.append("stem leaked options")
        if any(opt.count("(") != opt.count(")") for opt in options):
            reasons.append("incomplete options")
        if re.search(r"F\s*\)\s*[xy]\b", " ".join(options)):
            reasons.append("lost fraction")
        urdu_letters = re.findall(r"[\u0621-\u064A]", item["stemUr"])
        if item["stemUr"].count("۔") >= 6 and len(urdu_letters) < 8:
            reasons.append("empty stem")
        if item["answer"] not in LETTERS:
            reasons.append("missing answer")
        item["valid"] = not reasons
        item["reasons"] = reasons
        if reasons:
            problems.append(f"q{number}: {', '.join(reasons)}")
        questions.append(item)
    return {
        "engine": "biology-physics",
        "questions": questions,
        "problems": problems,
        "expected": expected,
    }


def bank_question(item: dict) -> dict:
    return {
        "number": item["number"],
        "stemEn": item["stemEn"],
        "stemUr": item["stemUr"],
        "optionsEn": item["optionsEn"],
        "optionsUr": item["optionsUr"],
        "answer": item["answer"],
        "page": item.get("page"),
    }


def write_bank(pdf_dir: Path, out_path: Path) -> dict:
    chapters = []
    total = 0
    for number, slug in CHAPTERS.items():
        pdf = pdf_dir / f"ch{number}.pdf"
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": slug,
                "pdf": f"Physics/ch{number}.pdf",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Physics)",
        "subject": "Physics",
        "grade": "9",
        "curriculum": "ptb",
        "total": total,
        "chapters": chapters,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return bank


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--write-bank":
        pdf_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_PDF_DIR
        out_path = Path(sys.argv[3]) if len(sys.argv) > 3 else BANK_PATH
        bank = write_bank(pdf_dir, out_path)
        json.dump({"total": bank["total"], "path": str(out_path)}, sys.stdout, ensure_ascii=False)
        sys.stdout.write("\n")
        return
    pdf = Path(sys.argv[1])
    json.dump(extract_pdf(pdf), sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
