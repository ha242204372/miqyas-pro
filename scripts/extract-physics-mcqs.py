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
            if not _is_script_token(other) and other["x1"] >= script["x"] - 2 and other["x"] <= script["x1"] + 6
        ]
        prose_left = any(len(host["text"].strip()) > 3 for host in host_left)
        if denominator and (not host_left or prose_left) and re.fullmatch(r"\d+", script["text"].strip()):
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
        left = [
            span
            for span in bases
            if -1.0 <= script["x"] - span["x1"] <= 6 and abs(span["y"] - script["y"]) <= 9.2
        ]
        host = max(left, key=lambda span: span["x1"]) if left else None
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
                and span["x"] < 560
                and not (span["text"].strip() in LETTERS and "Bold" in span["font"])
                and not (re.fullmatch(r"\d{1,3}", span["text"].strip()) and "Bold" in span["font"])
                # A minus or digit on the Urdu option line belongs to Urdu, not English.
                and not (
                    span["size"] <= 9
                    and span["y"] >= letter_y + 2
                    and any(
                        abs(span["y"] - other["y"]) <= 2.2
                        and abs(span["x"] - other["x"]) <= 16
                        and _jameel(other)
                        for other in spans
                    )
                )
            ]
            lines = _line_groups(body, 3.2)
            stem_lines = []
            option_lines = []
            pending = []
            for line in lines:
                line_y = sum(span["y"] for span in line) / len(line)
                # Stem lines start at the left margin. A wrapped option starts after its letter.
                if min(span["x"] for span in line) < 30.2 and line_y < letter_y - 12:
                    stem_lines.append(line)
                elif line_y >= letter_y - 6 or (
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
                    top = row_y - 28 if row_index == 0 else (prev_row_y + row_y) / 2
                    bottom = (row_y + next_row_y) / 2 if row_index + 1 < len(rows) else min(y1, answer_key_y) - 1
                    cell = [
                        span
                        for span in option_spans
                        if x0 <= span["x"] < x1 and top <= span["y"] < bottom
                    ]
                    cells[slot] = cell
                    options[slot] = join_option_math(cell)
            stem = join_stem_math(stem_spans)
            stem = re.sub(rf"^{number}\s*", "", stem).strip()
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


def _join_urdu_stem(runs: list[dict]) -> str:
    """Join an Urdu stem, keeping marks that sit below and to the right of the baseline."""
    runs = [run for run in runs if run["text"].strip() or run["text"] == " "]
    if not runs:
        return ""
    baseline_y = sorted(run["y"] for run in runs)[len(runs) // 2]
    core = [run for run in runs if abs(run["y"] - baseline_y) <= 3.2 and len(run["text"].strip()) >= 1]
    if not core:
        return BIO.join_urdu_lines(runs)
    right = max(run["x"] for run in core) + 36
    left = min(run["x"] for run in core) - 20
    kept = [run for run in runs if left <= run["x"] <= right and baseline_y - 8 <= run["y"] <= baseline_y + 22]
    joined = BIO.join_urdu_lines(kept or runs)
    # Marks to the right of the baseline are the start of the Urdu stem. Biology drops
    # that cluster when it sits well below the line, so put it back in stream order.
    lead = [run for run in kept if run["x"] > max(item["x"] for item in core) + 2 and run["y"] > baseline_y + 2]
    if lead:
        prefix = BIO.join_urdu(lead)
        if prefix == "مکینیک" and joined.startswith("نیکل"):
            # The painted stem is میکانیکل. The text layer drops the yeh and alef.
            joined = "میکانیکل" + joined[len("نیکل"):]
        elif prefix and prefix not in joined:
            joined = (prefix + " " + joined).strip()
    return joined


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


def rebuild_urdu_math(pdf: Path) -> dict[int, list[str]]:
    """Rebuild numeric Urdu options from the lower option line, keeping their own exponents."""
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
            y1 = anchors[index + 1][1] - 1.2 if index + 1 < len(anchors) else y + 78
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS and "Bold" in span["font"] and y < span["y"] < y1 and span["x"] < 620
            ]
            if len(letters) < 4:
                continue
            letter_y = min(span["y"] for span in letters)
            ordered = sorted(letters, key=lambda span: span["x"])[:4]
            bounds = _option_columns(ordered)
            options = []
            for x0, x1 in bounds:
                cell = [
                    span
                    for span in spans
                    if x0 <= span["x"] < x1
                    and letter_y + 3.5 <= span["y"] < y1
                    and span["text"].strip() not in LETTERS
                    and not (re.fullmatch(r"\d{1,3}", span["text"].strip()) and "Bold" in span["font"])
                ]
                has_urdu_words = any(_jameel(span) and re.search(r"[^\W\d_]", span["text"]) and not re.fullmatch(r"[\d\s./+\-−×=()]+", span["text"]) for span in cell)
                text = "" if has_urdu_words or not cell else join_formula(cell)
                options.append(text)
            rebuilt[number] = options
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
            stem_runs = [
                run
                for run in urdu
                if start["y"] - 3.2 <= run["y"] < option_top - 0.4 and run["x"] > 280
            ]
            stem = BIO.clean_urdu_stem(_join_urdu_stem(stem_runs)).replace("?", "؟")
            stem = re.sub(r"([:؟۔])\s*ن$", r"\1", stem).strip()
            options = []
            for col in bounds:
                cell = [run for run in urdu_options if BIO.in_column(run, col)]
                text = _join_urdu_option(cell)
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
    return text.replace("⁻1", "⁻¹").replace("⁻2", "⁻²").replace("⁻3", "⁻³")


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
    return re.sub(r"\s+", " ", text).strip()


def _same_numeric(left: str, right: str) -> bool:
    left_digits = re.sub(r"\D", "", left)
    right_digits = re.sub(r"\D", "", right)
    return bool(left_digits) and left_digits == right_digits and not re.search(r"[\u0600-\u06FF]", left)


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)
    BIO.answer_key = lambda _path, _expected: key
    chapter = BIO.extract_chapter(0, pdf=pdf, expected=expected)
    english = rebuild_english(pdf)
    urdu = rebuild_urdu(pdf)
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
        rebuilt_urdu = urdu.get(number)
        if rebuilt_urdu and rebuilt_urdu["stemUr"]:
            item["stemUr"] = rebuilt_urdu["stemUr"]
        if rebuilt_urdu and any(rebuilt_urdu["optionsUr"]):
            item["optionsUr"] = rebuilt_urdu["optionsUr"]
        if not any(str(opt).strip() for opt in item["optionsUr"]) and all(str(opt).strip() for opt in item["optionsEn"]):
            item["optionsUr"] = list(item["optionsEn"])
        else:
            repaired = []
            for urdu_opt, english_opt in zip(item["optionsUr"], item["optionsEn"]):
                urdu_text = str(urdu_opt).strip()
                english_text = str(english_opt).strip()
                # Numeric options can differ between the English and Urdu lines.
                # Keep a decoded Urdu number. Copy English only when Urdu is blank.
                if urdu_text:
                    repaired.append(urdu_text)
                elif english_text:
                    repaired.append(english_text)
                else:
                    repaired.append(urdu_text)
            item["optionsUr"] = repaired
        item["stemUr"] = re.sub(r"([:؟۔])\s*[\u0600-\u06FF]{1,4}$", r"\1", item["stemUr"]).strip()
        item["stemUr"] = repair_urdu_formula(item["stemUr"], item["stemEn"])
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
            urdu if urdu else english
            for urdu, english in zip(item["optionsUr"], item["optionsEn"])
        ]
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
