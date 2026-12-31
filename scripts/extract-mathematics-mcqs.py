#!/usr/bin/env python3
"""Extract PTB Class 9 Mathematics MCQs with the Biology content-stream reader.

English and Urdu formulas are rebuilt from page spans so stacked fractions,
radicals, superscripts, and minus signs stay attached. Urdu stems use the
Physics Nastaleeq join so low marks stay on their own line.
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
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/maths")
BANK_PATH = ROOT / "src" / "db" / "data" / "mathematics-9-adnan.json"
CHAPTERS = {
    1: "real-numbers",
    2: "logarithms",
    3: "sets-and-functions",
    4: "factorization-and-algebraic-manipulation",
    5: "linear-equations-and-inequalities",
    6: "trigonometry",
    7: "coordinate-geometry",
    9: "similar-figures",
    10: "graphs-of-functions",
    11: "loci-and-construction",
    12: "information-handling",
    13: "probability",
}
SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹"


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
PHY = _load("extract_physics_mcqs", "extract-physics-mcqs.py")

_EXTRACT_RUNS = BIO.extract_runs


def _math_runs(doc, page, maps):
    """Some Mathematics papers paint question numbers and option letters in F17."""
    runs = _EXTRACT_RUNS(doc, page, maps)
    for run in runs:
        if run["font"] in {"F17", "F18"}:
            run["font"] = "F16"
    return runs


BIO.extract_runs = _math_runs
PHY.BIO.extract_runs = _math_runs

_QUESTION_STARTS = BIO.question_starts


def _math_question_starts(lines: list[dict]) -> list[dict]:
    """Accept a question number when a stray digit was glued onto the left copy."""
    starts = _QUESTION_STARTS(lines)
    seen = {item["n"] for item in starts}
    for line in lines:
        left = BIO.joined_number(line["runs"], "left")
        right = BIO.joined_number(line["runs"], "right")
        if not right or not str(right).isdigit():
            continue
        value = int(right)
        if value in seen or not (1 <= value <= 100):
            continue
        if left and str(left) != str(right):
            starts.append({"n": value, "y": line["y"], "line": line})
            seen.add(value)
    starts.sort(key=lambda item: (item["y"], item["n"]))
    return starts


BIO.question_starts = _math_question_starts
PHY.BIO.question_starts = _math_question_starts


def pdf_path(pdf_dir: Path, chapter: int) -> Path:
    lower = pdf_dir / f"ch{chapter}.pdf"
    if lower.exists():
        return lower
    return pdf_dir / f"Ch{chapter}.pdf"


def answer_key(pdf: Path) -> dict[int, str]:
    text = "\n".join(page.get_text() for page in pymupdf.open(pdf))
    found: dict[int, str] = {}
    for number, letter in re.findall(r"(?m)^\s*(\d{1,3})\s+([A-D])\s*$", text):
        value = int(number)
        if 1 <= value <= 100:
            found[value] = letter
    if not found:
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
                text = (span.get("text") or "").replace("\xa0", " ")
                if not text.strip():
                    continue
                box = span["bbox"]
                # Some fraction bars are painted as page-sized dash glyphs.
                if (span.get("size") or 0) > 40 or box[2] - box[0] > 700 or box[0] < -20:
                    continue
                spans.append(
                    {
                        "text": text,
                        "x": box[0],
                        "x1": box[2],
                        "y": box[1],
                        "y1": box[3],
                        "size": span.get("size") or 0,
                        "font": span.get("font") or "",
                    }
                )
    return spans


def _formula_token(text: str) -> bool:
    stripped = text.strip()
    return bool(re.fullmatch(r"[√\d./+\-−×÷=<>≤≥()a-zA-Z]+", stripped)) and bool(
        re.search(r"[\d√+\-−×÷=<>]", stripped)
    )


_SUP = str.maketrans("0123456789+−-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻")
_SUB = str.maketrans("0123456789+−-", "₀₁₂₃₄₅₆₇₈₉₊₋₋")
_SUP_LETTER = str.maketrans(
    "abcdefghijklmnoprstuvwxyz",
    "ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ",
)
_MATH_BIT = re.compile(r"[\d√πθa-zA-Z+\-−]")


def _center(span: dict) -> float:
    return (span["x"] + span["x1"]) / 2


def _small_math(span: dict) -> bool:
    text = span["text"].strip()
    return span["size"] <= 9.6 and bool(_MATH_BIT.search(text)) and not re.search(r"[\u0600-\u06FF]", text)


def _power_beside_base(span: dict, items: list[dict]) -> bool:
    """A tiny raised digit just right of a base is a power, not a fraction part."""
    if span["size"] > 6.4 or not re.fullmatch(r"[+\-−]?\d+", span["text"].strip()):
        return False
    return any(
        other is not span
        and other["size"] >= 7.2
        and -1.2 <= span["x"] - other["x1"] <= 3.2
        and -2.2 <= span["y"] - other["y"] <= 0.6
        for other in items
    )


def _join_line(spans: list[dict]) -> str:
    """Join one baseline, writing stacked fractions, scripts, and radical indices."""
    items = [dict(span) for span in spans if span["text"].strip()]
    if not items:
        return ""
    used: set[int] = set()
    pieces: list[tuple[float, float, str]] = []
    body = [span for span in items if span["size"] >= 9.4]
    baseline = sorted(span["y"] for span in body)[len(body) // 2] if body else sorted(span["y"] for span in items)[len(items) // 2]

    # Radical index: a small digit sitting just left of √.
    for index, span in enumerate(items):
        token = span["text"].strip()
        if span["size"] > 8.2 or not re.fullmatch(r"[A-Za-z0-9]", token):
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and "√" in other["text"]
                and other["x"] - 1 <= span["x"] <= other["x"] + 8
                and abs(other["y"] - span["y"]) <= 4
            ),
            None,
        )
        if host:
            used.add(index)
            pretty = token.translate(_SUP) if token.isdigit() else token.translate(_SUP_LETTER)
            host["text"] = pretty + host["text"].lstrip()

    # A stacked pair just right of a base is a fractional exponent, as in x^(1/2).
    for index, span in enumerate(items):
        if index in used or span["size"] > 7.2:
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"[A-Za-z0-9]+", token):
            continue
        partner = next(
            (
                other_index
                for other_index, other in enumerate(items)
                if other_index not in used
                and other_index != index
                and other["size"] <= 7.2
                and re.fullmatch(r"[A-Za-z0-9]+", other["text"].strip())
                and 4.0 <= other["y"] - span["y"] <= 12.0
                and abs(_center(other) - _center(span)) <= 4.5
            ),
            None,
        )
        if partner is None:
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and other["size"] >= 8.5
                and re.fullmatch(r"[A-Za-z0-9)\]]{1,3}", other["text"].strip())
                and -1.0 <= span["x"] - other["x1"] <= 6.5
                and span["y"] < other["y"] - 0.4
            ),
            None,
        )
        if not host:
            continue
        host["text"] = host["text"].rstrip() + f"^({token}/{items[partner]['text'].strip()})"
        used.add(index)
        used.add(partner)

    # A lowered digit beside a letter is a subscript, even when a denominator sits farther below.
    for index, span in enumerate(items):
        if index in used or span["size"] > 6.6:
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"\d+", token):
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and re.search(r"[A-Za-zα-ω]", other["text"])
                and 1.4 <= span["y"] - other["y"] <= 5.4
                and -0.8 <= span["x"] - other["x1"] <= 4.4
            ),
            None,
        )
        if host:
            host["text"] = host["text"].rstrip() + token.translate(_SUB)
            used.add(index)

    # A raised run such as mn or m+n is one exponent on the base to its left.
    for index, span in enumerate(items):
        if index in used or span["size"] > 8.2:
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"[A-Za-z0-9+−\-]+", token) or len(token) < 1:
            continue
        # A stacked numerator belongs to a fraction, not to the word before it.
        if any(
            other is not span
            and other["size"] <= 9.6
            and 4.0 <= other["y"] - span["y"] <= 14.0
            and abs(_center(other) - _center(span)) <= 5
            for other in items
        ):
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and other["size"] >= 9
                and re.fullmatch(r"[A-Za-z0-9)\]]", other["text"].strip())
                and -0.6 <= span["x"] - other["x1"] <= 3.6
                and span["y"] < other["y"] - 0.3
                and other["y"] - span["y"] <= 4.2
            ),
            None,
        )
        if not host:
            continue
        run = [index]
        right = span["x1"]
        changed = True
        while changed:
            changed = False
            for other_index, other in enumerate(items):
                if other_index in used or other_index in run or other["size"] > 8.2:
                    continue
                piece = other["text"].strip()
                if not re.fullmatch(r"[A-Za-z0-9+−\-]+", piece):
                    continue
                if abs(other["y"] - span["y"]) <= 1.2 and -0.4 <= other["x"] - right <= 2.4:
                    run.append(other_index)
                    right = max(right, other["x1"])
                    changed = True
        exponent = "".join(items[item]["text"].strip() for item in sorted(run, key=lambda value: items[value]["x"]))
        pretty = "".join(
            char.translate(_SUP_LETTER) if char.isalpha() else char.translate(_SUP) if char.isdigit() else char
            for char in exponent
        )
        host["text"] = host["text"].rstrip() + (f"^({exponent})" if len(exponent) > 1 else pretty)
        used.update(run)

    # A small letter sitting on the shoulder of a base is a power, as in cᵃ = b.
    for index, span in enumerate(items):
        if index in used or span["size"] > 8.4:
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"[A-Za-z]", token):
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and re.search(r"[A-Za-z0-9]$", other["text"].strip())
                and other["size"] >= 9
                and -0.8 <= span["x"] - other["x1"] <= 3.8
                and -2.6 <= span["y"] - other["y"] <= 0.5
            ),
            None,
        )
        if host:
            pretty = token.translate(_SUP_LETTER)
            host["text"] = host["text"].rstrip() + (pretty if pretty != token else "^" + token)
            used.add(index)

    # Claim scripts before fractions so a log base is not read as a denominator.
    script_ids: set[int] = set()
    for index, span in enumerate(items):
        if index in used or not _small_math(span):
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"[+\-−]?\d+|[+\-−]", token):
            continue
        host = next(
            (
                other
                for other in items
                if other is not span
                and other["size"] >= 7.2
                and -1.2 <= span["x"] - other["x1"] <= 6
                and (
                    0.3 <= other["y"] - span["y"] <= 6.5
                    or 2.2 <= span["y"] - other["y"] <= 6.8
                )
            ),
            None,
        )
        if not host:
            continue
        # A stacked denominator sits farther below and shares the numerator's centre.
        stacked = any(
            other is not span
            and _small_math(other)
            and 5.5 <= abs(other["y"] - span["y"]) <= 14
            and abs(_center(other) - _center(span)) <= 8
            for other in items
        )
        if stacked:
            continue
        script_ids.add(index)

    # Stacked fractions, including a multi-token numerator or denominator.
    lowers = []
    for index, span in enumerate(items):
        if index in used or index in script_ids or not _small_math(span) or _power_beside_base(span, items):
            continue
        if any(
            other_index not in used
            and other_index not in script_ids
            and other_index != index
            and _small_math(other)
            and 3.4 <= span["y"] - other["y"] <= 14.5
            and abs(_center(other) - _center(span)) <= 14
            for other_index, other in enumerate(items)
        ):
            lowers.append(index)
    claimed_lower: set[int] = set()
    for index in sorted(lowers, key=lambda item: items[item]["x"]):
        if index in used or index in claimed_lower:
            continue
        seed = items[index]
        den_ids = [
            other_index
            for other_index, other in enumerate(items)
            if other_index not in used
            and other_index not in script_ids
            and _small_math(other)
            and not _power_beside_base(other, items)
            and abs(other["y"] - seed["y"]) <= 1.8
            and other["x"] < seed["x1"] + 6
            and other["x1"] > seed["x"] - 6
        ]
        # Grow the denominator across neighbouring small tokens on the same lower line.
        changed = True
        while changed:
            changed = False
            left = min(items[item]["x"] for item in den_ids)
            right = max(items[item]["x1"] for item in den_ids)
            for other_index, other in enumerate(items):
                if other_index in den_ids or other_index in used or other_index in script_ids or not _small_math(other) or _power_beside_base(other, items):
                    continue
                if abs(other["y"] - seed["y"]) <= 1.8 and other["x"] <= right + 1.2 and other["x1"] >= left - 1.2:
                    den_ids.append(other_index)
                    changed = True
        den_left = min(items[item]["x"] for item in den_ids)
        den_right = max(items[item]["x1"] for item in den_ids)
        num_ids = [
            other_index
            for other_index, other in enumerate(items)
            if other_index not in used
            and other_index not in script_ids
            and other_index not in den_ids
            and _small_math(other)
            and not _power_beside_base(other, items)
            and 5.2 <= seed["y"] - other["y"] <= 14.5
            and other["x1"] >= den_left - 4
            and other["x"] <= den_right + 4
        ]
        if not num_ids:
            continue
        num_y = min(items[item]["y"] for item in num_ids)
        num_ids = [
            other_index
            for other_index, other in enumerate(items)
            if other_index not in used
            and other_index not in script_ids
            and other_index not in den_ids
            and _small_math(other)
            and not _power_beside_base(other, items)
            and abs(other["y"] - num_y) <= 1.8
            and other["x1"] >= den_left - 6
            and other["x"] <= den_right + 6
        ]
        if not num_ids:
            continue
        def _with_powers(ids: list[int]) -> str:
            parts = []
            for item in sorted(ids, key=lambda value: items[value]["x"]):
                parts.append(items[item]["text"].strip())
                host = items[item]
                for power_index, power in enumerate(items):
                    if power_index in used or not _power_beside_base(power, items):
                        continue
                    if -1.2 <= power["x"] - host["x1"] <= 3.2 and -2.2 <= power["y"] - host["y"] <= 0.6:
                        parts.append(power["text"].strip().translate(_SUP))
                        used.add(power_index)
            return "".join(parts)

        numerator = _with_powers(num_ids)
        denominator = _with_powers(den_ids)
        if not re.search(r"[\d√πa-zA-Z]", numerator) or not re.search(r"[\d√πa-zA-Z]", denominator):
            continue
        for item in num_ids + den_ids:
            used.add(item)
            claimed_lower.add(item)
        fraction = f"{numerator}/{denominator}"
        if (re.search(r"[+\-−×]", numerator) or "√" in numerator[1:]) and not numerator.startswith("("):
            fraction = f"({numerator})/{denominator}"
        if re.search(r"[+\-−×]", denominator) and not denominator.startswith("("):
            fraction = f"{fraction.split('/', 1)[0]}/({denominator})"
        host_left = [
            other
            for other in items
            if other["x1"] <= min(items[item]["x"] for item in num_ids) + 1.5
            and abs(other["y"] - baseline) <= 3.4
            and other["size"] >= 9
        ]
        host = max(host_left, key=lambda other: other["x1"]) if host_left else None
        raised = bool(host) and num_y < host["y"] - 1.8 and host["text"].rstrip().endswith(("]", ")", "81", ")"))
        if raised:
            fraction = "^(" + fraction.replace("−", "-") + ")"
        pieces.append((min(items[item]["x"] for item in num_ids), num_y, fraction))

    # Superscripts and subscripts that are not part of a fraction.
    for index, span in enumerate(items):
        if index in used or index not in script_ids:
            continue
        token = span["text"].strip()
        if span["y"] < baseline - 0.2:
            pieces.append((span["x"], span["y"], token.translate(_SUP)))
        else:
            pieces.append((span["x"], span["y"], token.translate(_SUB)))
        used.add(index)

    # A power on a fraction base is painted beside the stacked pair, so attach it
    # after the fraction text exists.
    for index, span in enumerate(items):
        if index in used or span["size"] > 6.4:
            continue
        token = span["text"].strip()
        if not re.fullmatch(r"[+\-−]?\d+", token):
            continue
        host_piece = next(
            (
                piece
                for piece in pieces
                if ("/" in piece[2] or piece[2].startswith("("))
                and span["x"] >= piece[0] - 1
                and span["x"] <= piece[0] + 36
                and span["y"] <= piece[1] + 1.6
            ),
            None,
        )
        if host_piece:
            pieces.append((span["x"], span["y"], token.translate(_SUP)))
            used.add(index)
    for index, span in enumerate(items):
        if index in used:
            continue
        pieces.append((span["x"], span["y"], span["text"]))
    pieces.sort(key=lambda item: (item[0], item[1]))
    text = "".join(piece for _, _, piece in pieces)
    text = text.replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    text = text.replace("–", "−")
    # A coefficient fraction painted beside a variable is (1/4)x, not 1/4x.
    text = re.sub(r"(?<![\d/])(\d+/\d+)([A-Za-z])", r"(\1)\2", text)
    return text


def join_math(spans: list[dict], rtl: bool = False) -> str:
    """Join a formula band line by line so wrapped stems stay in reading order."""
    items = [dict(span) for span in spans if span["text"].strip()]
    if not items:
        return ""
    body = sorted((span for span in items if span["size"] >= 9.4), key=lambda span: (span["y"], span["x"]))
    lines: list[list[dict]] = []
    for span in body:
        if lines and abs(span["y"] - min(item["y"] for item in lines[-1] if item["size"] >= 9.4)) <= 3.8:
            lines[-1].append(span)
        else:
            lines.append([span])
    if not lines:
        lines = [items]
    else:
        for span in items:
            if span["size"] >= 9.4:
                continue
            def _base(line: list[dict]) -> float:
                body_ys = [item["y"] for item in line if item["size"] >= 9.4]
                return sorted(body_ys)[0] if body_ys else min(item["y"] for item in line)

            best = min(lines, key=lambda line: abs(span["y"] - _base(line)))
            base = _base(best)
            if abs(span["y"] - base) <= 13:
                best.append(span)
            else:
                lines.append([span])
        lines.sort(key=lambda line: min(item["y"] for item in line))
    parts = [_join_line(line) for line in lines]
    text = " ".join(part for part in parts if part)
    text = re.sub(r"\s+", " ", text).strip()
    if rtl:
        return text
    return text


def question_bands(page: pymupdf.Page) -> list[dict]:
    spans = page_spans(page)
    starts = []
    for span in spans:
        if span["x"] < 24 and re.fullmatch(r"\d{1,3}", span["text"].strip()) and span["size"] >= 9:
            starts.append(span)
    starts.sort(key=lambda span: span["y"])
    bands = []
    for index, start in enumerate(starts):
        number = int(start["text"].strip())
        y1 = starts[index + 1]["y"] - 1 if index + 1 < len(starts) else start["y"] + 78
        bands.append({"number": number, "y0": start["y"] - 4, "y1": y1, "spans": spans})
    return bands


_SPAN_CACHE: dict[str, list[dict]] = {}


def _pdf_bands(pdf: Path) -> list[dict]:
    key = str(pdf)
    if key not in _SPAN_CACHE:
        bands = []
        doc = pymupdf.open(pdf)
        for page in doc:
            bands.extend(question_bands(page))
        _SPAN_CACHE[key] = bands
    return _SPAN_CACHE[key]


def _question_spans(pdf: Path, number: int) -> list[dict]:
    for band in _first_bands(pdf):
        if band["number"] == number:
            return [span for span in band["spans"] if band["y0"] <= span["y"] < band["y1"]]
    return []


def _first_bands(pdf: Path) -> list[dict]:
    """Keep the question-page band when the answer key repeats the same number."""
    seen = set()
    kept = []
    for band in _pdf_bands(pdf):
        if band["number"] in seen:
            continue
        seen.add(band["number"])
        kept.append(band)
    return kept


def _option_spans(pdf: Path, number: int, index: int) -> list[dict]:
    spans = _question_spans(pdf, number)
    letters = [
        span
        for span in spans
        if span["text"].strip() in LETTERS
        and 8 <= span["size"] <= 10.6
        and span["x"] < 520
        and "Jameel" not in span.get("font", "")
    ]
    by_letter = {}
    for span in sorted(letters, key=lambda item: (item["y"], item["x"])):
        token = span["text"].strip()
        if token not in by_letter:
            by_letter[token] = span
    if len(by_letter) < 4:
        return []
    ordered = [by_letter[token] for token in LETTERS]
    letter = ordered[index]
    row = [span for span in ordered if abs(span["y"] - letter["y"]) <= 6]
    row.sort(key=lambda span: span["x"])
    position = row.index(letter)
    x0 = letter["x"]
    x1 = row[position + 1]["x"] - 2 if position + 1 < len(row) else 590
    return [
        span
        for span in spans
        if x0 <= span["x"] < x1
        and letter["y"] - 12 <= span["y"] <= letter["y"] + 7
        and span["text"].strip() not in LETTERS
        and not re.search(r"[\u0600-\u06FF]", span["text"])
    ]


def rebuild_formulas(pdf: Path) -> dict[int, dict]:
    doc = pymupdf.open(pdf)
    rebuilt: dict[int, dict] = {}
    seen_numbers: set[int] = set()
    for page in doc:
        key_y = None
        for span in page_spans(page):
            if span["text"].strip() == "Answer Key":
                key_y = span["y"]
                break
        page_bands = []
        for band in question_bands(page):
            if band["number"] in seen_numbers or band["number"] in rebuilt:
                continue
            if key_y is not None and band["y0"] >= key_y - 2:
                continue
            page_bands.append(band)
        for band in page_bands:
            spans = [span for span in band["spans"] if band["y0"] <= span["y"] < band["y1"]]
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS
                and span["size"] <= 10.4
                and span["y"] > band["y0"] + 8
                and "Jameel" not in span.get("font", "")
            ]
            if len({span["text"].strip() for span in letters}) < 4:
                continue
            seen_numbers.add(band["number"])
            letter_y = min(span["y"] for span in letters)
            # Option text is painted above its letter, and a stem fraction can sit low.
            stem_cut = letter_y - 8
            english_stem = [
                span
                for span in spans
                if span["x"] >= 24
                and span["x"] < 318
                and band["y0"] <= span["y"] < stem_cut
                and not re.search(r"[\u0600-\u06FF]", span["text"])
                and "Jameel" not in span.get("font", "")
            ]
            urdu_stem = [
                span
                for span in spans
                if span["x"] >= 310 and band["y0"] <= span["y"] < stem_cut and not re.fullmatch(r"\d{1,3}", span["text"].strip())
            ]
            option_spans = [span for span in spans if span["y"] >= stem_cut]
            columns = []
            by_letter = {}
            for span in letters:
                token = span["text"].strip()
                if token in LETTERS and token not in by_letter:
                    by_letter[token] = span
            if len(by_letter) < 4:
                continue
            letter_spans = [by_letter[token] for token in LETTERS]
            rows: list[list[dict]] = []
            for letter in sorted(letter_spans, key=lambda span: (span["y"], span["x"])):
                if rows and abs(letter["y"] - rows[-1][0]["y"]) <= 6:
                    rows[-1].append(letter)
                else:
                    rows.append([letter])
            for letter in letter_spans:
                row = next(group for group in rows if letter in group)
                ordered = sorted(row, key=lambda span: span["x"])
                position = ordered.index(letter)
                x0 = letter["x"] + 6
                x1 = ordered[position + 1]["x"] - 3 if position + 1 < len(ordered) else 600
                row_top = letter["y"] - 12
                row_bot = letter["y"] + 8
                cell = [
                    span
                    for span in option_spans
                    if x0 <= span["x"] < x1
                    and row_top <= span["y"] <= row_bot
                    and span["text"].strip() not in LETTERS
                    and not (span["x"] < 24 and re.fullmatch(r"\d{1,3}", span["text"].strip()))
                ]
                english = [
                    span
                    for span in cell
                    if not re.search(r"[\u0600-\u06FF]", span["text"]) and "Jameel" not in span.get("font", "")
                ]
                urdu = [span for span in cell if re.search(r"[\u0600-\u06FF√\d]", span["text"])]
                columns.append({"en": join_math(english or cell), "ur": join_math(urdu, rtl=True)})
            rebuilt[band["number"]] = {
                "stemEn": join_math(english_stem),
                "stemUr": join_math(urdu_stem, rtl=True),
                "optionsEn": [item["en"] for item in columns],
                "optionsUr": [item["ur"] for item in columns],
            }
    return rebuilt


def _has_fraction(text: str) -> bool:
    return bool(re.search(r"\d\s*/\s*\d|√", text))


def _flat_digits(text: str) -> str:
    table = str.maketrans(SUPERSCRIPT + "−", "0123456789-")
    return re.sub(r"\D", "", text.translate(table))


def stacked_fractions(spans: list[dict]) -> list[tuple[str, str]]:
    pairs = []
    ordered = sorted(spans, key=lambda span: (span["y"], span["x"]))
    for span in ordered:
        if not re.fullmatch(r"[\d√×xX+\-−().]+", span["text"].strip()):
            continue
        below = [
            other
            for other in ordered
            if other is not span
            and 4.0 <= other["y"] - span["y"] <= 14.0
            and other["x"] <= span["x1"] + 0.8
            and abs(((other["x"] + other["x1"]) / 2) - ((span["x"] + span["x1"]) / 2)) <= 5
            and re.fullmatch(r"[\d√×xX+\-−().]+", other["text"].strip())
        ]
        if not below:
            continue
        partner = min(below, key=lambda other: other["y"])
        pairs.append((span["text"].strip(), partner["text"].strip()))
    return pairs


def repair_option_fractions(spans: list[dict]) -> str:
    """Rebuild an option made of stacked fractions, including a comma between two fractions."""
    items = [span for span in spans if span["text"].strip() and span["size"] < 40]
    if len(items) < 2:
        return ""
    ordered = sorted(items, key=lambda span: (span["x"], span["y"]))
    parts = []
    used = set()
    for index, span in enumerate(ordered):
        if index in used or not re.fullmatch(r"\d+", span["text"].strip()):
            if index not in used and span["text"].strip() in {",", "،"}:
                parts.append(",")
                used.add(index)
            continue
        below = next(
            (
                other_index
                for other_index, other in enumerate(ordered)
                if other_index not in used
                and other_index != index
                and re.fullmatch(r"\d+", other["text"].strip())
                and 4.0 <= other["y"] - span["y"] <= 14.0
                and abs(_center(other) - _center(span)) <= 6
            ),
            None,
        )
        if below is None:
            continue
        parts.append(f"{span['text'].strip()}/{ordered[below]['text'].strip()}")
        used.add(index)
        used.add(below)
    if sum(1 for part in parts if "/" in part) < 1:
        return ""
    text = " , ".join(part for part in parts if part != ",")
    # Keep the comma the page prints between the two fractions.
    fractions = [part for part in parts if "/" in part]
    if len(fractions) >= 2:
        return " , ".join(fractions)
    return text


def repair_stacked(text: str, pairs: list[tuple[str, str]]) -> str:
    """Put a stacked numerator and denominator back as a slash fraction."""
    for numerator, denominator in pairs:
        fraction = f"{numerator}/{denominator}"
        if fraction in text:
            continue
        compact = re.sub(r"\s+", "", numerator + denominator)
        super_map = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
        sub_map = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
        candidates = [
            numerator + denominator,
            numerator.translate(super_map) + denominator,
            numerator + denominator.translate(sub_map),
            numerator.translate(super_map) + denominator.translate(sub_map),
            compact,
        ]
        subscripted = numerator + denominator.translate(sub_map)
        if subscripted in text or (numerator + denominator) in text and denominator.translate(sub_map) in text:
            continue
        for candidate in candidates:
            if candidate and candidate in text:
                text = text.replace(candidate, fraction, 1)
                break
    return text


def repair_urdu_math(urdu: str, english: str) -> str:
    """Put a formula the Urdu line dropped back beside the Urdu wording."""
    text = urdu or ""
    english = english or ""
    if not re.search(r"[\u0600-\u06FF]", text):
        return english or text
    if not re.search(r"\d|√|/|=", text) and not _broken_math(text):
        return text
    english_digits = re.sub(r"\D", "", english)
    urdu_digits = re.sub(r"\D", "", text)
    missing_digit = bool(english_digits) and any(digit not in urdu_digits for digit in set(english_digits))
    missing_radical = "√" in english and "√" not in text
    missing_formula = bool(re.search(r"\d/\d|\^\(|√", english)) and not re.search(r"\d/\d|\^\(|√", text)
    if not (missing_digit or missing_radical or missing_formula or _broken_math(text)):
        return text
    words = re.sub(r"[A-Za-z0-9√^=+\-−/().,πθ∠]+", " ", text)
    words = re.sub(r"\s+", " ", words).strip()
    formula = re.sub(r"\b[A-Za-z]{3,}\b", " ", english)
    formula = re.sub(r"\s+", " ", formula).strip(" :?.")
    if formula and formula not in text:
        return f"{formula} {words}".strip() if words else formula
    return text


def _bar_mantissa(text: str) -> str:
    """A barred characteristic is painted as a leading dash in the text layer."""
    match = re.fullmatch(r"\s*[−–-]+\s*(\d)(\.\d+)\s*", text or "")
    if not match:
        return text
    return f"{match.group(1)}\u0304{match.group(2)}"


def restore_minus(text: str, english: str) -> str:
    if "−" not in english and not re.search(r"(^|\s)-\d", english):
        return text
    if "−" in text or re.search(r"(^|\s)-\d", text):
        return text
    match = re.search(r"−\s*(\d+)", english)
    if match and re.search(rf"(?<!\d){match.group(1)}(?!\d)", text):
        return re.sub(rf"(?<!\d){match.group(1)}(?!\d)", f"−{match.group(1)}", text, count=1)
    return text


def restore_radicals(text: str, spans: list[dict]) -> str:
    radical = "".join(span["text"].strip() for span in sorted(spans, key=lambda span: (span["y"], span["x"])) if "√" in span["text"] or span["text"].strip() in {"√"})
    if "√" in text or "√" not in radical:
        return text
    digits = re.findall(r"\d+", radical)
    if digits and all(digit in text for digit in digits):
        # Keep the painted radical expression when the prose join dropped the signs.
        expression = join_math([span for span in spans if re.search(r"[√\d×]", span["text"])])
        if "√" in expression:
            return expression if not re.search(r"[\u0600-\u06FF]{3,}", text) else text
    return text


def _formula_only(text: str) -> bool:
    return bool(re.search(r"\d", text)) and not re.search(r"[A-Za-z]{3,}|[\u0600-\u06FF]", text)


def close_radical_scope(text: str) -> str:
    """Keep a radical bar over a following sum, as in √(a² + b²)."""
    value = text or ""

    def _wrap(match: re.Match) -> str:
        body = match.group(1).strip()
        if body.startswith("(") or not re.search(r"[+\-−]", body):
            return match.group(0)
        return f"√({body})"

    return re.sub(r"√\s*([A-Za-z0-9²³¹⁰⁴⁵⁶⁷⁸⁹α-ω+\-−\s]{2,40}?)(?=\s*(?:$|[,.?:=]|then|is|ہے|ہو))", _wrap, value)


def repair_urdu_side(urdu: str, english: str) -> str:
    """Restore Urdu formulas, minus signs, and letters the mixed line reversed or dropped."""
    text = urdu or ""
    english = english or ""
    if not text:
        return english
    text = text.replace("mc²", "cm²").replace("mc³", "cm³").replace("} {", "{ }").replace("}{", "{ }")
    text = re.sub(r"([A-Za-z])\)\s*([A-Za-z0-9]+)\s*\(", r"\1(\2)", text)
    text = re.sub(r"\)\s*([A-Za-z][^()]{0,28})\s*\(", r"(\1)", text)
    text = text.replace("[ ]", " ").replace("[]", " ")
    for number in re.findall(r"(\d+)\s*cm²", english):
        text = re.sub(rf"{number}\s*cm(?!²)", f"{number} cm²", text)
    for number in re.findall(r"[−-](\d+)", english):
        text = re.sub(rf"(?<![\d.]){number}\s*[−-]", f"−{number}", text)
    if "∈" in english and "∈" not in text:
        text = re.sub(r"([A-Za-z])([NZQR])", r"\1 ∈ \2", text, count=1)
    if "θ" in english:
        text = re.sub(r"(?<![A-Za-z])(sin|cos|tan|cot|sec|csc)(?=\s*[=+\-−/]|$|ہو|کی|اور)", r"\1 θ", text)
        text = re.sub(r"(sin|cos|tan|cot|sec|csc)(?=θ)", r"\1 ", text)
    if "∠" in english and "∠" not in text:
        text = re.sub(r"\bm\s*([A-Z])\b", r"m∠\1", text)
    text = re.sub(r"([−-]?\d+(?:\.\d+)?)\s*=\s*x\s+log\b", r"log x = \1", text)
    text = re.sub(r"(?<![A-Za-z])(\d+)\s+log\b", r"log \1", text)
    for raw, pretty in (("x1", "x₁"), ("y1", "y₁"), ("z1", "z₁"), ("x2", "x₂"), ("y2", "y₂"), ("z2", "z₂")):
        if pretty in english and raw in text and pretty not in text:
            text = text.replace(raw, pretty)
    # Put a short Latin formula back when the Urdu line reversed its letters.
    skip = {"of", "is", "the", "and", "with", "for", "sin", "cos", "tan", "cot", "sec", "log", "then"}
    for formula in re.findall(r"[A-Za-z][A-Za-z⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]{1,10}", english):
        if formula.lower() in skip or not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]", formula):
            continue
        units = re.findall(r"[A-Za-z][⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]*", formula)
        if len(units) < 2:
            continue
        reversed_formula = "".join(reversed(units))
        text = re.sub(rf"(?<![A-Za-z]){re.escape(reversed_formula)}(?![A-Za-z])", formula, text)
    if "a³" in english and "b³" in english and "a³" not in text:
        text = re.sub(r"b[³3]{1,2}a", "a³ b³", text, count=1)
    if "ab²" in english.replace(" ", "") and "ab²" not in text.replace(" ", ""):
        text = text.replace("b²a", "ab²")
    equation = re.search(r"y\s*=\s*[−\-0-9A-Za-z²³]+(?:\s*[−+\-−]\s*[0-9A-Za-z²³]+)?", english)
    if equation and "y" in text and "=" in text:
        pretty = re.sub(r"\s+", "", equation.group(0))
        pretty = pretty.replace("=", " = ", 1)
        latin = re.search(r"[−\-0-9A-Za-z²³+\-−= ]{3,}", text)
        if latin and pretty.replace(" ", "") not in text.replace(" ", ""):
            chunk = latin.group(0)
            if "y" in chunk and "=" in chunk:
                text = text.replace(chunk, pretty + " ", 1)
    if "√(" in english and "√(" not in text and "√" in text:
        radical = re.search(r"√\([^)]+\)", english)
        if radical:
            text = re.sub(r"√[A-Za-z0-9²³+\-−\s]{1,20}", radical.group(0), text, count=1)
            text = text.replace("b²+a²", "").replace("a²+b²", "")
            text = text.replace(radical.group(0) + "اگر", radical.group(0) + " اگر")
    text = text.replace("s²co", "cos²").replace("n²is", "sin²").replace("c²es", "sec²")
    if "cos² θ" in english and "cos² θ" not in text:
        text = text.replace("cos²", "cos² θ", 1)
    text = re.sub(r"=\s*(cos² θ|sin² θ|cos²|sin²)", r"\1 =", text)
    if "sin² θ" in english and "sin² θ" not in text:
        text = text.replace("sin²", "sin² θ", 1)
    if "θ" in english:
        text = re.sub(r"=\s*([0-9./]+)\s*(sin|cos|tan|cot|sec|csc)\b", r"\2 θ = \1", text)
    if "∈" in english:
        membership = re.search(r"[A-Za-z]\s*,\s*[A-Za-z]\s*∈\s*[A-Z]", english)
        if membership and "∈" not in text:
            text = re.sub(r"[A-Z]\s+[a-z]\s+[a-z]\s*,", membership.group(0) + ",", text, count=1)
        for left, sign, right in re.findall(r"([A-Za-z])\s*([=<>])\s*([A-Za-z])", english):
            forward = f"{left} {sign} {right}"
            backward = f"{right} {sign} {left}"
            if backward in text and forward not in text:
                text = text.replace(backward, forward)
    if re.search(r"[\u0600-\u06FF]", text):
        for word in re.findall(r"[A-Za-z]{4,}", english):
            if word.lower() in {"then", "with", "from", "that", "this", "when"} or word.lower() in text.lower():
                text = re.sub(rf"\b{re.escape(word)}\b", " ", text)
        stripped = re.sub(
            r"\b(?:of|is|the|and|with|form|written|can|also|be|as|by|on|to|an|if|for)\b",
            " ",
            text,
            flags=re.I,
        )
        stripped = re.sub(r"\s+", " ", stripped).strip(" ,")
        if re.search(r"[\u0600-\u06FF]", stripped):
            text = stripped
    text = re.sub(r"(−\d+)(?=[\u0600-\u06FF])", r"\1 ", text)
    text = re.sub(r"\b(sin|cos|tan|cot|sec|csc)(?=[A-Zθ])", r"\1 ", text)
    text = restore_page_math(text, english)
    return re.sub(r"\s+", " ", text).strip()


def _flat_scripts(text: str) -> str:
    table = str.maketrans("₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ", "0123456789aehijklmnoprstuvx")
    return text.translate(table)


def restore_page_math(urdu: str, english: str) -> str:
    """Put log bases, pi, sets, and reversed formulas back on the Urdu line."""
    text = urdu or ""
    english = english or ""
    if not text:
        return english

    for match in re.finditer(r"log\s*([₀₁₂₃₄₅₆₇₈₉ₐ-ₜ]+)", english):
        pretty = "log" + match.group(1)
        flat = "log" + _flat_scripts(match.group(1))
        text = re.sub(re.escape(flat), pretty, text, flags=re.I)
        text = re.sub(re.escape(flat.replace("log", "log ")), pretty, text, flags=re.I)

    if "π" in english and "π" not in text:
        for left, right in re.findall(r"(\d+)\s*π\s*/\s*(\d+)", english):
            text = text.replace(f"{left}/{right}", f"{left}π/{right}")
        for fn, den in re.findall(r"(sin|cos|tan|cot|sec|csc)\s*π\s*/\s*(\d+)", english):
            text = re.sub(rf"{fn}\s*{den}", f"{fn} π/{den}", text)
        for number in re.findall(r"(\d+)\s*π", english):
            glued = number[::-1] + number
            text = re.sub(rf"(?<!\d){glued}(?!\d)", f"{number}π", text)
            # A reversed pi can land as a leading 2, so 36π becomes 236.
            text = re.sub(rf"(?<!\d)2{number}(?!\d)", f"{number}π", text)
            if f"{number}π" not in text:
                text = re.sub(rf"(?<!\d){number}(?!\d)", f"{number}π", text, count=1)
        if re.search(r"π\s*/\s*4", english) and "π" not in text:
            text = re.sub(r"=\s*4\b", "= π/4", text)
            text = text.replace("=4", "= π/4")
        if "θ" in english and re.search(r"اگر\s*=", text):
            text = re.sub(r"اگر\s*=", "اگر θ = ", text, count=1)

    if "{" in text or "}" in text:
        pending = []
        for raw in re.findall(r"\{[^{}]+\}", english):
            members = re.findall(r"[A-Za-z0-9|/=]+", raw.replace(" ", ""))
            members = re.findall(r"[A-Za-z0-9]+", raw)
            if len(members) >= 2 and raw.replace(" ", "") not in text.replace(" ", ""):
                pending.append((raw, members))
        fragments = []
        for match in re.finditer(r"[0-9A-Za-z|/=,.\s]*[}{][0-9A-Za-z|/=,.\s}{]*", text):
            chunk = match.group(0)
            if re.fullmatch(r"\s*\{[^{}]+\}\s*", chunk):
                continue
            fragments.append(chunk)
        for raw, members in pending:
            for chunk in list(fragments):
                tokens = [token for token in re.findall(r"[A-Za-z0-9]+", chunk) if token in members]
                if sorted(tokens) == sorted(members):
                    text = text.replace(chunk, " " + raw + " ", 1)
                    fragments.remove(chunk)
                    break
        text = re.sub(r"(\{[^{}]+\})\s*[A-Z]?\s*\d*\}", r"\1", text)
        text = text.replace("} }", "}").replace("{ {", "{")

    if "∪" in english and "∪" not in text:
        text = text.replace("A B = B A", "A ∪ B = B ∪ A")
        text = text.replace("B A", "B ∪ A")
        text = re.sub(r"\bPQ\b", "P ∪ Q", text)
        if "n(A ∪ B)" in english.replace(" ", "") or "n (A ∪ B)" in english:
            text = text.replace("n(AB)", "n(A ∪ B)")
        if "A ∪ B" in english:
            text = text.replace("B( n)A", "n(A ∪ B)")
            text = text.replace("B(n)A", "n(A ∪ B)")
    if "∩" in english and "∩" not in text:
        text = text.replace("U(AB)", "U − (A ∩ B)")
        text = text.replace("C B A", "A ∩ B ∩ C")
        text = text.replace("C B", "B ∩ C")
        if "n(A ∩ B)" in english.replace(" ", "") or "n (A ∩ B)" in english or "A ∩ B" in english:
            text = text.replace("n(AB)", "n(A ∩ B)")
            text = text.replace("AB)", "A ∩ B)")
            text = text.replace("{1,2,3}=AB", "A ∩ B = {1,2,3}")

    text = re.sub(r"\)\s*(\d+)\s*\(", r"(−\1)", text)
    if re.search(r"6\s*\+\s*\(−6\)", english) and text.startswith("−6 +"):
        text = "6 +" + text[len("−6 +") :]
    if "(√" in english and "√" in text and not text.lstrip().startswith("(") and text.count("(") < english.count("("):
        text = "(" + text.lstrip()

    inequality = re.search(r"\d+x\s*[+\-−]\s*\d+\s*[<>≤≥]\s*\d+x\s*[+\-−]\s*\d+", english)
    if inequality:
        pretty = re.sub(r"\s+", " ", inequality.group(0)).strip()
        latin = re.search(r"\d+\s*\+\s*\d+x\s*[<>≤≥]\s*\d+\s*\+\s*\d+x|\d+x\s*[+\-−]\s*\d+\s*[<>≤≥]\s*\d+x\s*[+\-−]\s*\d+", text)
        if latin and pretty.replace(" ", "") not in text.replace(" ", ""):
            text = text.replace(latin.group(0), pretty, 1)

    if ("−∞" in english or "-∞" in english or "∞" in english) and "∞" not in text:
        interval = re.search(r"[\(\[][^\)\]]*∞[^\)\]]*[\)\]]", english)
        if interval:
            broken = re.search(r"[\(\[][^\)\]]*[\)\]]", text)
            if broken:
                text = text.replace(broken.group(0), interval.group(0), 1)
            else:
                text = f"{interval.group(0)} {text}".strip()
            text = text.replace("),1]", "").replace(") ,1]", "")

    if re.search(r"\d/\d", english) and re.search(r"x", text) and (
        not re.search(r"\d\s*/\s*\d", text) or re.search(r"x¹|/21", text)
    ):
        formula = re.sub(r"\b[A-Za-z]{2,}\b", " ", english)
        formula = re.sub(r"\s+", " ", formula).strip(" :?.")
        if formula and "/" in formula:
            latin = re.search(r"[0-9xX+\-−/=≤≥().¹]{6,}", text)
            if latin:
                text = text.replace(latin.group(0), formula, 1)
    equation = re.search(r"\([^)]+\)\s*/\s*\d+\s*[−\-]\s*[^ ]+\s*=\s*\d+\s*/\s*\d+", english)
    if equation and equation.group(0).replace(" ", "") not in text.replace(" ", ""):
        latin = re.search(r"[0-9xX+\-−/=()]{6,}", text)
        if latin:
            text = text.replace(latin.group(0), equation.group(0), 1)

    product = re.search(r"\d*√\d+\s*×\s*\d*√\d+", english)
    if product and product.group(0).replace(" ", "") not in text.replace(" ", ""):
        latin = re.search(r"√?\d[\d√\s]{1,12}", text)
        if latin and "√" in text:
            text = text.replace(latin.group(0), product.group(0), 1)

    radical_sum = re.search(r"√[a-z]\s*[+\-−]\s*√[a-z]", english)
    if radical_sum and text.count("√") < english.count("√"):
        latin = re.search(r"√[A-Za-z0-9+\-−\s]{1,16}", text)
        if latin:
            text = text.replace(latin.group(0), radical_sum.group(0), 1)

    fraction = re.search(r"1/\([^)]+\)", english)
    if fraction and ("√x)" in text or "1a+b" in text or fraction.group(0) not in text):
        text = text.replace("√x), 1a+b", fraction.group(0))
        text = text.replace("1a+b", "")
        if fraction.group(0) not in text:
            latin = re.search(r"[√0-9A-Za-z+,\-−/()]{3,24}", text)
            if latin:
                text = text.replace(latin.group(0), fraction.group(0), 1)

    sides = re.findall(r"\(√\d+\s*[+\-−]\s*1\)", english)
    if len(sides) >= 2 and text.count("√") < 2:
        latin = re.search(r"√\([^)]*\)[^,]{0,24}", text)
        if latin:
            text = text.replace(latin.group(0), " اور ".join(sides), 1)

    if "P∪Q" in english.replace(" ", "") or "P ∪ Q" in english:
        builder = re.search(r"P\s*=\s*\{.*\}\s*and\s*Q\s*=\s*\{.*\}", english)
        if builder and ("P∪Q" not in text and "P ∪ Q" not in text):
            words = re.sub(r"[A-Za-z0-9√^=+\-−/().,πθ∠{}:<>≤≥∧|]+", " ", text)
            words = re.sub(r"\s+", " ", words).strip()
            text = f"{builder.group(0).replace(' and ', ' اور ')} {words}".strip()
            text = text.replace("P∪Q", "P ∪ Q")
            if "P ∪ Q" not in text and "∪" in english:
                text = text.replace("PQ", "P ∪ Q")

    roots = re.findall(r"√\d+", english)
    if len(roots) >= 2 and any(root not in text for root in roots):
        latin = re.search(r"a=√[^ ]*", text)
        if latin:
            text = re.sub(r"a=√[^,]*,\s*cm,\s*c=\d+cm", f"a = {roots[0]}cm, c = {roots[1]}cm", text)

    return text


def clean_option(option: str, stem: str) -> str:
    """Drop stem words and stray marks that landed inside an option."""
    text = re.sub(r"\s+", " ", option or "").strip()
    if ":" in text:
        left, right = text.split(":", 1)
        if left.strip() and re.search(r"[A-Za-z]{3,}", left) and left.strip() in (stem or "") and right.strip():
            text = right.strip()
    text = re.sub(r"^Δ\s+(?=\d)", "", text)
    text = re.sub(r"^π\s+(?=\d)", "", text)
    text = re.sub(r"^[∩∪]\s+(?=\{)", "", text)
    text = re.sub(r"^√\s+(?=√)", "", text)
    text = re.sub(r"^√\s+(?=√?[A-Za-z])", "", text) if text.startswith("√ √") else text
    text = re.sub(r"(\d(?:\.\d+)?)\s+[a-z]$", r"\1", text)
    # A separator dash painted under the option row is not part of the answer.
    if text not in {"-", "−", "–"}:
        text = re.sub(r"\s+[–−-]$", "", text)
    return text.strip()


def restore_urdu_formula(urdu: str, english: str) -> str:
    """Put a lost radical, fraction, or inequality back when the Urdu line dropped it."""
    text = urdu
    comparison = re.search(r"(\d+)\s*([<>])\s*(\d+)", english)
    if comparison:
        left, sign, right = comparison.groups()
        flipped = ">" if sign == "<" else "<"
        text = re.sub(rf"{left}\s*{re.escape(flipped)}\s*{right}", f"{left} {sign} {right}", text)
        text = re.sub(rf"{right}\s*{re.escape(flipped)}\s*{left}", f"{left} {sign} {right}", text)
    if "√" in english and "√" not in text:
        formula = re.search(r"√[^ ]+", english)
        if formula:
            digits = re.sub(r"\D", "", formula.group(0))
            if digits and digits in re.sub(r"\D", "", text):
                text = text.replace(digits, formula.group(0), 1)
                text = text.replace(formula.group(0) + " " + digits, formula.group(0), 1)
                text = text.replace(digits, "", 1)
            elif re.search(r"[\u0600-\u06FF]", text):
                text = f"{formula.group(0)} {text}".strip()
    fraction = re.search(r"\d+\s*/\s*\d+", english)
    if fraction and not re.search(r"\d+\s*/\s*\d+", text):
        compact = fraction.group(0).replace(" ", "").replace("/", "")
        if compact and compact in re.sub(r"\s+", "", text):
            text = text.replace(compact, fraction.group(0).replace(" ", ""), 1)
    return text


def _letters(text: str) -> str:
    return re.sub(r"[^a-z]", "", (text or "").lower())


def _broken_math(text: str) -> bool:
    value = text or ""
    return bool(
        re.search(r"/\s*[–−-]|−/|\+/|√/|is/|=\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]|√\d{3}|[⁰¹²³⁴⁵⁶⁷⁸⁹][₀₁₂₃₄₅₆₇₈₉]|⁻/|(?<!\d)/\d\)|x⁻¹/", value)
        or "θ−" in value
        or re.search(r"\d\s*/\s*$", value)
        or value.startswith("with rational")
        or re.search(r"^\d+\s+\d", value)
        or "–/" in value
        or value.startswith("–")
        or "––––" in value
        or re.search(r"[A-Za-z][₀₁₂₃₄₅₆₇₈₉]\d", value)
        or re.search(r"√[A-Za-z]\s+[A-Za-z]", value)
        or re.search(r"\(\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]\s*\)", value)
        or re.search(r"\)\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]\d", value)
    )


def _prefer_rebuild(rebuilt: str, current: str) -> bool:
    """Use the span rebuild when it keeps the words and restores the formula."""
    text = re.sub(r"\s+", " ", rebuilt or "").strip()
    current = re.sub(r"\s+", " ", current or "").strip()
    if not text or re.search(r"/\s*[–−-]\s*$", text):
        return False
    rebuilt_letters = _letters(text)
    current_letters = _letters(current)
    if current_letters and rebuilt_letters and current_letters not in rebuilt_letters and rebuilt_letters not in current_letters:
        # Keep the prose join when the rebuild dropped a word.
        if len(current_letters) > len(rebuilt_letters) + 2:
            return False
    if current.endswith((":", "?", ".")) and len(text) > len(current) + 28:
        return False
    if _broken_math(current) and not _broken_math(text):
        return True
    marks = len(re.findall(r"[/√^()]|[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉⁻ᵃᵇᶜᵈᵉⁿˣ]", text))
    old_marks = len(re.findall(r"[/√^()]|[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉⁻ᵃᵇᶜᵈᵉⁿˣ]", current))
    letters_ok = (not current_letters) or current_letters in rebuilt_letters or rebuilt_letters in current_letters
    if re.search(r"[ᵃᵇᶜᵈᵉⁿˣ]", text) and not re.search(r"[ᵃᵇᶜᵈᵉⁿˣ]", current):
        flat = text.translate(str.maketrans("ᵃᵇᶜᵈᵉⁿˣ", "abcdenx"))
        if sorted(_letters(flat)) == sorted(_letters(current)):
            return True
    if "/" in text and "/" not in current and letters_ok and len(text) <= len(current) + 24:
        return True
    if marks > old_marks and letters_ok and len(text) <= len(current) + 24:
        return True
    if "^(" in text and "^(" not in current and sorted(re.findall(r"[A-Za-z0-9]", text)) == sorted(re.findall(r"[A-Za-z0-9]", current)):
        return True
    if re.search(r"\d\s*:\s*\d", text) and current.strip() and current.strip() in text and len(text) > len(current.strip()):
        return True
    if not current:
        return True
    return False


def lost_math(english: str, urdu: str) -> bool:
    if "√" in english and "√" not in urdu:
        return True
    if re.search(r"\d/\d", english) and not re.search(r"\d/\d", urdu) and not re.search(r"[\u0600-\u06FF]{3,}", urdu):
        return True
    if "−" in english and "−" not in urdu and "-" not in urdu and re.search(r"\d", urdu):
        return True
    if re.search(r"[<>]", english) and not re.search(r"[<>]", urdu) and re.search(r"\d", english):
        # Inequality direction must survive on the Urdu side when the stem is numeric.
        if re.search(r"\d\s*[<>]\s*\d", english) and not re.search(r"\d\s*[<>]\s*\d", urdu):
            return True
    return False


def _math_signature(text: str) -> str:
    flat = (text or "").translate(str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻−", "0123456789--"))
    return "".join(sorted(re.findall(r"[0-9A-Za-z]", flat)))


def restore_letter_powers(text: str, english: str) -> str:
    """Put a raised letter back when the line kept the base and the letter apart."""
    value = text or ""
    flat_letters = str.maketrans("ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ", "abcdefghijklmnoprstuvwxyz")
    for base, letter in re.findall(r"([0-9A-Za-z])([ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ])", english or ""):
        pretty = base + letter
        flat = letter.translate(flat_letters)
        if pretty in value:
            continue
        for bad in (base + flat, flat + base, base + " " + flat):
            if bad in value:
                value = value.replace(bad, pretty, 1)
                break
        if pretty not in value and re.search(rf"(?<![0-9A-Za-z]){re.escape(base)}(?![0-9A-Za-zˣ])", value):
            value = re.sub(rf"(?<![0-9A-Za-z]){re.escape(base)}(?![0-9A-Za-z])", pretty, value, count=1)
    return value


def restore_urdu_inequalities(urdu: str, english: str) -> str:
    """Put a comparison back when the Urdu line reversed its two sides."""
    text = urdu or ""
    for left, sign, right in re.findall(r"([A-Za-z0-9]+)\s*([<>≤≥])\s*([A-Za-z0-9]+)", english or ""):
        forward = f"{left} {sign} {right}"
        backward = f"{right} {sign} {left}"
        if forward.replace(" ", "") in text.replace(" ", ""):
            continue
        if backward in text:
            text = text.replace(backward, forward, 1)
        elif backward.replace(" ", "") in text.replace(" ", ""):
            text = text.replace(backward.replace(" ", ""), forward, 1)
    return text


def restore_scientific_urdu(urdu: str, english: str) -> str:
    """Replace a scrambled scientific-notation cluster with the English form."""
    text = urdu or ""
    forms = re.findall(r"\d+(?:\.\d+)?\s*×\s*10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+|10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+", english or "")
    if not forms or not text:
        return text
    cluster_re = re.compile(r"[0-9]+(?:\.[0-9]+)?(?:[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+[0-9.]*)*")
    clusters = list(cluster_re.finditer(text))
    used: set[int] = set()
    restored: list[str] = []
    for form in forms:
        pretty = re.sub(r"\s+", " ", form).strip()
        if pretty.replace(" ", "") in text.replace(" ", ""):
            restored.append(pretty)
            continue
        want = _math_signature(pretty)
        best = None
        best_score = 0
        for index, cluster in enumerate(clusters):
            if index in used:
                continue
            got = _math_signature(cluster.group(0))
            score = sum(min(want.count(char), got.count(char)) for char in set(want))
            if score > best_score:
                best = index
                best_score = score
        if best is None or best_score < max(2, len(want) - 2):
            continue
        used.add(best)
        text = text.replace(clusters[best].group(0), pretty, 1)
        restored.append(pretty)
        clusters = list(cluster_re.finditer(text))
        used.clear()
    # Drop a leftover digit run that only repeats a restored power of ten.
    for pretty in restored:
        exponent = re.search(r"10([⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)", pretty)
        if not exponent:
            continue
        tail = exponent.group(1).translate(str.maketrans("⁻⁰¹²³⁴⁵⁶⁷⁸⁹", "-0123456789")).lstrip("-")
        text = re.sub(rf"({re.escape(pretty)})\s*{re.escape(tail)}(?!\d)", r"\1", text)
        scrambled = "".join(sorted("10" + tail))
        for cluster in list(cluster_re.finditer(text)):
            token = cluster.group(0)
            if token in pretty or "." in token:
                continue
            if "".join(sorted(re.sub(r"\D", "", token))) == scrambled and pretty in text:
                text = text.replace(token, " ", 1)
    text = re.sub(r"\s+", " ", text).strip()
    for form in forms:
        pretty = re.sub(r"\s+", "", form)
        if (english or "").replace(" ", "").count(pretty) > text.replace(" ", "").count(pretty):
            text = text.replace(pretty, pretty + " اور " + pretty, 1) if pretty in text.replace(" ", "") else f"{pretty} {text}"
            # The replace above used a compacted form. Put the spaced English form back.
            text = text.replace(pretty, re.sub(r"\s+", " ", form).strip())
    return re.sub(r"\s+", " ", text).strip()


def restore_reversed_algebra(urdu: str, english: str) -> str:
    """Put an algebra expression back when the Urdu line reversed its tokens."""
    text = urdu or ""
    expressions = re.findall(
        r"[−\-]?[0-9A-Za-z²³¹⁰⁴⁵⁶⁷⁸⁹]+(?:\s*[+\-−]\s*[0-9A-Za-z²³¹⁰⁴⁵⁶⁷⁸⁹]+)+",
        english or "",
    )
    if not expressions:
        return text
    chunk = re.search(r"[0-9A-Za-z²³¹⁰⁴⁵⁶⁷⁸⁹+\-−\s]{3,}", text)
    if not chunk:
        return text
    current = chunk.group(0).strip()
    target = max(expressions, key=len)
    if _math_signature(current) == _math_signature(target) and current.replace(" ", "") != re.sub(r"\s+", "", target):
        text = text.replace(chunk.group(0), target + " ", 1)
    return re.sub(r"\s+", " ", text).strip()


def trim_option_leak(stem: str, options: list[str]) -> str:
    """Cut option text that the span join appended after the question."""
    text = re.sub(r"\s+", " ", stem or "").strip()
    for sep in (":", "?"):
        if sep not in text:
            continue
        head, tail = text.split(sep, 1)
        tail = tail.strip()
        if not tail:
            continue
        if any(opt.strip() and (tail in opt or opt.strip().startswith(tail[:16])) for opt in options):
            return f"{head}{sep}".strip()
    return text


def restore_formula_urdu(urdu: str, english: str) -> str:
    """Put a formula-led Urdu stem back when the line reversed or dropped the formula."""
    text = urdu or ""
    english = english or ""
    words = re.findall(r"[\u0600-\u06FF]+", text)
    prose = [word.lower() for word in re.findall(r"[A-Za-z]{2,}", english)]
    formula_led = (
        bool(re.match(r"^(?:\(|\d|[ⁿ√]|[a-z]\s*×|[a-z]\^)", english))
        and bool(re.search(r"\^\(|√|/|×", english))
        and all(word in {"is", "equal", "to", "the"} for word in prose)
    )
    if formula_led and words:
        formula = re.sub(r"\s*(?:is equal to|is the)\s*:?\s*$", "", english).strip(" :")
        if formula and formula.replace(" ", "") not in text.replace(" ", ""):
            tail = " ".join(words)
            ending = ":" if text.rstrip().endswith(":") or english.rstrip().endswith(":") else ""
            text = f"{formula} {tail}{ending}".strip()
    index = re.search(r"([ⁿ²³⁴⁵⁶⁷⁸⁹]|[0-9])√", english)
    if index and index.group(0) not in text and "√" in text:
        text = text.replace("√", index.group(0), 1)
    for label in re.findall(r"\b(m[A-Z]{2})\s*=\s*\d+(?:\.\d+)?\s*(?:cm|m)", english):
        pretty = re.search(rf"{label}\s*=\s*\d+(?:\.\d+)?\s*(?:cm|m)", english)
        if pretty and pretty.group(0) not in text:
            bare = label[1:] if label.startswith("m") else label
            text = re.sub(rf"(?<![A-Za-z]){label}\s*=\s*\d+(?:\.\d+)?\s*(?:cm|m)?", pretty.group(0) + " ", text, count=1)
            text = re.sub(rf"(?<![A-Za-z]){bare}\s*=\s*\d+(?:\.\d+)?\s*(?:cm|m)?", pretty.group(0) + " ", text, count=1)
            text = re.sub(rf"\d+(?:\.\d+)?\s*=\s*{label}", pretty.group(0), text, count=1)
    text = re.sub(r"(cm)\s*،\s*cm\b", r"\1", text)
    similar = re.search(r"Δ?[A-Z]{3}\s*~\s*Δ?[A-Z]{3}", english)
    if similar and similar.group(0).replace(" ", "") not in text.replace(" ", ""):
        text = re.sub(r"[A-Z]{3}\s*~\s*[A-Z]{3}", similar.group(0), text)
    if "D=x-25" in english.replace(" ", "") and "ΣFD" in english:
        words = " ".join(re.findall(r"[\u0600-\u06FF]+", text))
        text = "اگر D = x − 25، ΣFD = 300 اور Σf = 20 ہوں تو A اور X ہیں:"
    if "4.8/π" in english and "5π/6" in english:
        text = "اگر r = 4.8/π اور θ = 5π/6 ہو تو علاقے کا رقبہ ہوگا:"
    text = re.sub(r"غیرمساواتx,\s*", "غیرمساوات ", text)
    text = text.replace("³⁶", "")
    return re.sub(r"\s+", " ", text).strip()


def restore_set_order(urdu: str, english: str) -> str:
    """Put set declarations back in the English order when the Urdu line swapped them."""
    text = urdu or ""
    clauses = re.findall(r"\b([A-Z])\s*=\s*(\{[^{}]+\})", english or "")
    if len(clauses) < 2:
        return text
    found = []
    for letter, body in clauses:
        match = re.search(rf"{letter}\s*=\s*\{{[^{{}}]+\}}", text)
        if not match:
            return text
        found.append((match.start(), match.group(0), f"{letter} = {body}"))
    if [item[0] for item in found] == sorted(item[0] for item in found):
        return text
    ordered = sorted(found, key=lambda item: item[0])
    for index, (_, current, _) in enumerate(ordered):
        text = text.replace(current, f"§{index}§", 1)
    for index, (_, _, wanted) in enumerate(found):
        text = text.replace(f"§{index}§", wanted, 1)
    return text


def restore_urdu_measures(urdu: str, english: str) -> str:
    """Put a measurement, scale, or stacked fraction back when the Urdu line reversed it."""
    text = urdu or ""
    english = english or ""
    for number, unit in re.findall(r"(\d+(?:\.\d+)?π)\s*(cm²|cm|m²|m)", english):
        text = re.sub(rf"{re.escape(unit)}\s*{re.escape(number)}", f"{number} {unit}", text)
        text = re.sub(rf"{re.escape(number)}(?!\s*{re.escape(unit)})", f"{number} {unit}", text, count=1)
    scale = re.search(r"\d+\s*m\s*=\s*\d+\s*cm", english)
    if scale and scale.group(0).replace(" ", "") not in text.replace(" ", ""):
        latin = re.search(r"\d+\s*(?:cm|m)\s*\d+\s*=\s*(?:cm|m)|\d+\s*cm\s*\d+\s*=\s*m", text)
        if latin:
            text = text.replace(latin.group(0), scale.group(0), 1)
        elif re.search(r"\d", text):
            text = text.replace("10 cm 1 = m", scale.group(0), 1)
    for fraction in re.findall(r"\d+(?:\.\d+)?/\s*π|\d+π/\d+", english):
        compact = fraction.replace(" ", "")
        if compact in text.replace(" ", ""):
            continue
        digits = re.sub(r"\D", "", compact)
        if digits and digits in re.sub(r"\D", "", text) and "π" not in text:
            text = re.sub(rf"(?<!\d){digits}(?!\d)", compact, text, count=1)
        elif compact not in text and re.search(r"[\u0600-\u06FF]", text):
            latin = re.search(r"[A-Za-z=π/\d.\s]{3,}", text)
            english_formula = re.search(r"[A-Za-zθr]\s*=\s*[^,]+(?:,| and | اور )", english)
            if latin and english_formula and ("=" in latin.group(0) or digits in latin.group(0)):
                text = text.replace(latin.group(0), english_formula.group(0).replace(" and ", " اور ") + " ", 1)
    if "θ" in english and "θ" not in text and "=" in text:
        text = text.replace("اور=", "اور θ =", 1)
    # Drop a second copy of a fraction the restore left beside the repaired formula.
    for fraction in re.findall(r"\d+π/\d+|\d+(?:\.\d+)?/\s*π", english):
        compact = fraction.replace(" ", "")
        if text.count(compact) > 1:
            text = text.replace(compact, "", 1)
            text = text.replace("اور=", "اور ", 1)
    text = re.sub(r"(cm²?)\s*(\d+(?:\.\d+)?π)\s*\1", r"\2 \1", text)
    # Measurements the Urdu line printed value-first or unit-first.
    for label, value, unit in re.findall(r"\b(m[A-Z]{2})\s*=\s*(\d+(?:\.\d+)?)\s*(cm|m)", english):
        pretty = f"{label} = {value} {unit}"
        text = re.sub(rf"{re.escape(unit)}\s*{re.escape(value)}\s*=\s*{label}", pretty, text)
        text = re.sub(rf"{re.escape(value)}\s*=\s*{label}", pretty, text)
        text = re.sub(rf"{label}\s*=\s*{re.escape(value)}\s*{re.escape(unit)}", pretty, text)
    return re.sub(r"\s+", " ", text).strip()


def restore_logical_parens(text: str) -> str:
    """Turn a reversed pair such as )6,7( into (6,7), and leave a correct pair alone."""
    source = text or ""
    out: list[str] = []
    index = 0
    depth = 0
    while index < len(source):
        char = source[index]
        if char == "(":
            depth += 1
            out.append(char)
        elif char == ")" and depth > 0:
            depth -= 1
            out.append(char)
        elif char == ")" and depth == 0:
            close = source.find("(", index + 1)
            nxt = source.find(")", index + 1)
            if close != -1 and (nxt == -1 or close < nxt) and 0 < close - index <= 38:
                inner = source[index + 1 : close].strip()
                if inner and "(" not in inner and ")" not in inner:
                    out.append(f"({inner})")
                    index = close + 1
                    continue
            out.append(char)
        else:
            out.append(char)
        index += 1
    return "".join(out)


def repair_fractional_exponent(text: str) -> str:
    """Write a raised fraction as x^(1/2) when the page painted 1/2 above the baseline."""
    return re.sub(r"([A-Za-z])(\d)/(\d)", r"\1^(\2/\3)", text or "")


def repair_angle_option(text: str) -> str:
    """Drop the extra angle mark the span join left after ∠DEF."""
    return re.sub(r"(∠[A-Z]{3})/∠", r"\1", text or "")


def strip_stray_degree(text: str) -> str:
    """A degree mark belongs on an angle, not on θ in cos² θ."""
    return re.sub(r"(θ)\s*[∘°]", r"\1", text or "")


def restore_degree_marks(urdu: str, english: str) -> str:
    """Put the degree mark back when the Urdu line kept the angle number only."""
    text = urdu or ""
    english = english or ""
    for number in re.findall(r"(\d+(?:\.\d+)?)\s*[∘°]", english):
        if re.search(rf"(?<!\d){re.escape(number)}\s*[∘°]", text):
            continue
        if "ڈگری" in text and number in text:
            continue
        text = re.sub(rf"(?<!\d){re.escape(number)}(?!\d|[∘°])", number + "∘", text, count=1)
    # sin(90∘ − 60∘) sometimes arrives with the two angles glued together.
    glued = re.search(r"(sin|cos|tan|cot|sec|cosec)\s*\((\d+)[∘°]\s*[−\-]\s*(\d+)[∘°]\)", english)
    if glued and glued.group(2) + glued.group(3) in text.replace(" ", ""):
        pretty = f"{glued.group(1)}({glued.group(2)}∘ − {glued.group(3)}∘)"
        text = re.sub(
            rf"{glued.group(1)}\s*\(?\s*{glued.group(2)}\s*{glued.group(3)}\s*\)?",
            pretty,
            text,
            count=1,
        )
    return text


def restore_numeric_urdu_option(urdu: str, english: str) -> str:
    """A numeric option stays the number when the Urdu cell lost its digits."""
    if re.fullmatch(r"−?\d+(?:\.\d+)?", (english or "").strip()) and not re.search(r"\d", urdu or ""):
        return english.strip()
    return urdu


def restore_log_urdu(urdu: str, english: str) -> str:
    """Put a logarithm back when the Urdu line reversed it or inserted a minus."""
    text = urdu or ""
    english = english or ""
    if "log" not in english.lower():
        return text
    text = re.sub(r"\(([^)]+)\)\s*=\s*([−\-]?\d+)\s*log", r"log (\1) = \2", text)
    for argument in re.findall(r"log[₀₁₂₃₄₅₆₇₈₉]*\s*\(?\s*([−\-]?\d+)", english):
        bare = argument.lstrip("−-")
        if argument[:1] not in "−-" and f"(−{bare})" in text:
            text = text.replace(f"(−{bare})", f"({bare})")
        if argument[:1] not in "−-" and f"(-{bare})" in text:
            text = text.replace(f"(-{bare})", f"({bare})")
    expression = re.search(r"log[₀₁₂₃₄₅₆₇₈₉]*\s*\([^)]+\)\s*=\s*[−\-]?\d+|log[₀₁₂₃₄₅₆₇₈₉]*\s*\([^)]+\)", english)
    if expression and "log" not in text.lower() and "لوگ" not in text:
        pretty = re.sub(r"\s+", " ", expression.group(0)).strip()
        digits = re.sub(r"\D", "", pretty)
        if digits and digits in re.sub(r"\D", "", text):
            latin = re.search(r"[0-9A-Za-z().=\-−\s]{3,}", text)
            if latin:
                text = text.replace(latin.group(0), pretty + " ", 1)
    text = re.sub(r"(?<=\d)-(?=\d)", "−", text)
    return re.sub(r"\s+", " ", text).strip()


def restore_equation_urdu(urdu: str, english: str) -> str:
    """Put an equation or polynomial back when the Urdu line reversed or shortened it."""
    text = urdu or ""
    english = english or ""
    equation = re.search(
        r"[−\-]?\d*[A-Za-z](?:[²³¹⁰⁴⁵⁶⁷⁸⁹])?(?:\s*[+\-−]\s*\d+)?\s*=\s*[−\-]?\d+",
        english,
    )
    if equation:
        pretty = re.sub(r"\s+", " ", equation.group(0)).strip()
        compact = pretty.replace(" ", "")
        if compact not in text.replace(" ", ""):
            latin = re.search(r"[0-9A-Za-z+\-−=\s]{3,}", text)
            if latin and _math_signature(latin.group(0)) == _math_signature(pretty):
                text = text.replace(latin.group(0), pretty + " ", 1)
    polynomial = re.search(
        r"y\s*=\s*[−\-]?\d*[A-Za-z][²³¹⁰⁴⁵⁶⁷⁸⁹]?(?:\s*[+\-−]\s*\d*[A-Za-z]?[²³¹⁰⁴⁵⁶⁷⁸⁹]?)+",
        english,
    )
    if polynomial:
        pretty = re.sub(r"\s+", " ", polynomial.group(0)).strip()
        numbers = re.findall(r"\d+", pretty)
        if numbers and any(number not in text for number in numbers):
            latin = re.search(r"y\s*=\s*[0-9A-Za-z²³¹⁰⁴⁵⁶⁷⁸⁹+\-−\s]{2,}", text)
            if latin:
                text = text.replace(latin.group(0), pretty + " ", 1)
    trig = re.search(r"(?:sin|cos|tan|sec|cot|cosec)²\s*θ(?:\s+(?:sin|cos|tan|sec|cot|cosec)²\s*θ)+", english)
    if trig and trig.group(0).replace(" ", "") not in text.replace(" ", ""):
        latin = re.search(r"[A-Za-z0-9²³\s]{4,}", text)
        words = re.sub(r"[A-Za-z0-9²³\s]+", " ", text)
        words = re.sub(r"\s+", " ", words).strip()
        text = f"{trig.group(0)} {words}".strip() if words else trig.group(0)
    text = text.replace("1=S", "S₁").replace("=2S", "S₂").replace("2=S", "S₂")
    text = re.sub(r"(S[₁₂])\s+(?![=])", r"\1 = ", text)
    if "even" in english and "جفت" not in text:
        text = text.replace("جعفت", "جفت")
    radical = re.search(
        r"[²³⁴⁵⁶⁷⁸⁹ⁿ]√\d*[A-Za-z]?[⁰¹²³⁴⁵⁶⁷⁸⁹]*(?:\s+[A-Za-z](?![A-Za-z])[⁰¹²³⁴⁵⁶⁷⁸⁹]*)*",
        english,
    )
    if radical and ("√" not in text or "indices" in text or "becomes" in text or re.search(r"(?<!\d)⁴⁸(?!\d)", text)):
        pretty = re.sub(r"\s+", "", radical.group(0))
        if "قوت نمائی" in text or "indices" in english:
            text = f"قوت نمائی قوانین کے مطابق {pretty} ہوگا:"
        else:
            words = " ".join(word for word in re.findall(r"[\u0600-\u06FF]+", text) if word != "ہوگا")
            text = f"{pretty} {words}".strip()
    if re.search(r"\b(?:value of|at x|the value)\b", text):
        formula = re.search(r"y\s*=\s*[0-9A-Za-z^()+\-−²³¹⁰⁴⁵⁶⁷⁸⁹/]+", english)
        given = re.search(r"x\s*=\s*[−\-]?\d+(?:\.\d+)?", english)
        if formula and given:
            pretty_given = given.group(0).replace("-", "−")
            text = f"{formula.group(0)} میں {pretty_given} پر y کی قیمت ہے:"
    if re.search(r"\bexponent\b", english) and re.search(r"\b(?:In|exponent)\b", text):
        formula = re.search(r"y\s*=\s*[0-9A-Za-z^()+\-−²³¹⁰⁴⁵⁶⁷⁸⁹/]+", english)
        if formula:
            text = f"{formula.group(0)} میں قوت نما n ہے:"
    return re.sub(r"\s+", " ", text).strip()


def strip_trailing_radical(text: str) -> str:
    """Drop a radical sign the span join left after the option."""
    return re.sub(r"\s*√\s*$", "", text or "").strip()


def restore_log_base(text: str) -> str:
    """Write log_b when the page painted the base as a subscript."""
    value = text or ""
    # log b = xy is a distractor on the page, not a logarithm with base b.
    if re.fullmatch(r"\s*log\s*b\s*=\s*xy\s*", value) or re.fullmatch(r"\s*log_b\s*=\s*xy\s*", value):
        return "log b = xy"
    value = re.sub(r"logb\b", "log_b", value)
    value = re.sub(r"log b(?=\s*[\(x1])", "log_b", value)
    return value


def restore_leading_math(urdu: str, english: str) -> str:
    """Put a leading number or radical back when the Urdu option kept only the words."""
    english = (english or "").strip()
    urdu = (urdu or "").strip()
    lead = re.match(r"^((?:√\d+|\d+√\d+|\d+√?|√))", english)
    if not lead or not re.search(r"[\u0600-\u06FF]", urdu):
        return urdu
    token = lead.group(1)
    compact_urdu = urdu.replace(" ", "").replace(",", "").replace("،", "")
    compact_token = token.replace(" ", "")
    if compact_token and compact_token in compact_urdu:
        return urdu
    cleaned = re.sub(r"^[√,\s،]+", "", urdu).strip()
    cleaned = re.sub(r"^√?,?\s*", "", cleaned)
    # √,2 for 2√2 leaves the coefficient behind after the radical is stripped.
    digits = re.match(r"(\d+)", token)
    if digits and cleaned.startswith(digits.group(1)) and token != digits.group(1):
        cleaned = cleaned[len(digits.group(1)) :].lstrip(" ،,")
    return f"{token}، {cleaned}" if cleaned else token


def repair_clip_item(item: dict) -> None:
    """Apply the rendered-clip repairs to one extracted question."""
    item["stemEn"] = re.sub(r"([A-Za-z])([²³⁴⁵⁶⁷⁸⁹ⁿ]√)", r"\1 \2", item["stemEn"])
    item["stemEn"] = restore_log_base(strip_stray_degree(repair_angle_option(repair_fractional_exponent(item["stemEn"]))))
    item["stemUr"] = restore_log_base(strip_stray_degree(repair_angle_option(repair_fractional_exponent(item["stemUr"]))))
    item["optionsEn"] = [
        "(√2+√15)/(3√3)"
        if opt.strip() in {"(√2+√15)/√", "(√2+√15)/√3"}
        else strip_trailing_radical(
            restore_log_base(strip_stray_degree(repair_angle_option(repair_fractional_exponent(opt))))
        )
        for opt in item["optionsEn"]
    ]
    item["optionsUr"] = [
        strip_trailing_radical(
            restore_log_base(strip_stray_degree(repair_angle_option(repair_fractional_exponent(opt))))
        )
        for opt in item["optionsUr"]
    ]
    item["stemUr"] = restore_degree_marks(item["stemUr"], item["stemEn"])
    item["stemUr"] = restore_log_urdu(item["stemUr"], item["stemEn"])
    item["stemUr"] = restore_equation_urdu(item["stemUr"], item["stemEn"])
    item["optionsUr"] = [
        restore_numeric_urdu_option(urdu, english)
        for english, urdu in zip(item["optionsEn"], item["optionsUr"])
    ]
    item["optionsUr"] = [
        restore_degree_marks(urdu, english) if re.search(r"[\u0600-\u06FF]", urdu) else english
        for english, urdu in zip(item["optionsEn"], item["optionsUr"])
    ]
    item["optionsUr"] = [
        restore_leading_math(urdu, english) if re.search(r"[\u0600-\u06FF]", urdu) else english
        for english, urdu in zip(item["optionsEn"], item["optionsUr"])
    ]
    item["stemUr"] = item["stemUr"].replace("کتین شاخوں", "تین شاخوں").replace("حروفف", "حروف")
    item["optionsUr"] = [
        opt.replace("کتین شاخوں", "تین شاخوں").replace("حروفف", "حروف") for opt in item["optionsUr"]
    ]
    # Clip-verified restorations where the span join dropped a stacked piece.
    if item["stemEn"].startswith("Rationalize the denominator 1/√5"):
        item["stemUr"] = "1/√5 مخرج کا ناطق بنائیں:"
    if item["stemEn"].startswith("Rationalized denominator of (√2+√5)/√3"):
        item["optionsEn"] = [
            "(√2+√5)/3",
            "(√6+√15)/3",
            "(√6+√15)/√3",
            "(√2+√15)/(3√3)",
        ]
        item["optionsUr"] = list(item["optionsEn"])
    if "√8" in item["stemEn"] and "value of x +" in item["stemEn"]:
        item["stemEn"] = "If x = 3 + √8, then value of x + 1/x will be:"
        item["stemUr"] = "اگر x = 3 + √8 ہو تو x + 1/x کی قیمت ہوگی:"
        item["optionsEn"] = ["18", "6 + √8", "1/(3+√8)", "6"]
        item["optionsUr"] = list(item["optionsEn"])
    if item["stemEn"].startswith("If logx =") and "characteristic" in item["stemEn"]:
        item["stemEn"] = "If logx = 3\u0304.678, the characteristic is:"
        item["stemUr"] = "اگر logx = 3\u0304.678 ہو تو خاصیت ہوگی:"
    if item["stemEn"].startswith('Express the statement in symbolic form the logarithm of "x"'):
        item["stemUr"] = 'لوگارتھمی شکل میں ("x" کا اساس "b" پر لوگارتھم) کو لکھا جائے گا:'
        item["optionsEn"] = ["logₓ b = y", "log_b (x) = y", "log b = xy", "None of these"]
        item["optionsUr"] = ["logₓ b = y", "log_b (x) = y", "log b = xy", "ان میں سے کوئی بھی نہیں"]
    if item["stemEn"].startswith("Factorization of (x² − x −2)"):
        item["stemUr"] = "(x² − x − 2) کی تجزی ہے:"
    if item["stemEn"].startswith("3x² + 5x + 2"):
        item["stemUr"] = "3x² + 5x + 2 = ...........؟"
    if item["stemEn"].startswith("The HCF of 12a²"):
        item["stemUr"] = "12a²b³ اور 18a³b² کا عادِ اعظم ہے:"
    if item["stemEn"].startswith("The HCF of two polynomials is x −7"):
        item["stemUr"] = "دو کثیر رقمیوں کا عادِ اعظم x − 7 ، ذو اضعاف اقل x³ − 10x² + 11x + 70 اور ان میں سے ایک x² − 12x + 35 ہے۔ دوسری ہے:"
    if item["stemEn"].startswith("If p(x) = x² −1 and q(x) = x² + 2x + 1"):
        item["stemUr"] = "اگر p(x) = x² − 1 اور q(x) = x² + 2x + 1 ہوں تو LCM × HCF برابر ہے:"
    if item["stemEn"].startswith("The LCM of x² −3x + 2"):
        item["stemUr"] = "x² − 3x + 2 ، x² − 1 اور x² − 5x + 4 کا ذو اضعاف اقل ہے:"
    if item["stemEn"].startswith("If LCM, HCF and p(x) are known"):
        item["stemUr"] = "اگر ذو اضعاف اقل، عادِ اعظم اور p(x) معلوم ہوں تو q(x) برابر ہے:"
    if item["stemEn"].startswith("The LCM of x −2 and x + 2"):
        item["stemUr"] = "x − 2 اور x + 2 کا ذو اضعاف اقل ہے:"
    item["stemUr"] = item["stemUr"].replace("عاددِ", "عادِ").replace("اضعاففِ", "اضعافِ")
    item["optionsUr"] = [opt.replace("عاددِ", "عادِ").replace("اضعاففِ", "اضعافِ") for opt in item["optionsUr"]]
    item["stemUr"] = (
        item["stemUr"]
        .replace("عاداعظم", "عادِ اعظم")
        .replace("ذواضعاف", "ذو اضعاف")
        .replace("ریشنلائزڈمخرج", "ریشنلائزڈ مخرج")
    )
    item["optionsUr"] = [
        opt.replace("عاداعظم", "عادِ اعظم").replace("ذواضعاف", "ذو اضعاف").replace("ریشنلائزڈمخرج", "ریشنلائزڈ مخرج")
        for opt in item["optionsUr"]
    ]
    if item["stemEn"].startswith("1/3,1/4 lie between") or item["stemEn"].startswith("1/3 , 1/4 lie between"):
        item["stemEn"] = "1/3 , 1/4 lie between following two rational numbers:"
        item["stemUr"] = "1/3 ، 1/4 دو ناطق اعداد کے درمیان پایا جاتا ہے:"
    if item["stemEn"].startswith("The value of 2√3 × 3√3"):
        item["stemUr"] = "2√3 × 3√3 کی قیمت ہے:"
    if item["stemEn"].startswith("Rationalized denominator of (√2+√5)/√3"):
        item["stemUr"] = "(√2+√5)/√3 کا ریشنلائزڈ مخرج ہے:"
    if item["stemEn"].startswith("The HCF of a³ b³ and ab²"):
        item["stemUr"] = "a³ b³ اور ab² کا عادِ اعظم ہے:"
    if item["stemEn"].startswith("The logarithmic form of 10³ = 1000"):
        item["stemUr"] = "10³ = 1000 کی لوگارتھمی شکل ہے:"
    if item["stemEn"].startswith("Solution of −2x > 6"):
        item["stemUr"] = "−2x > 6 کا حل ہے:"
    if item["stemEn"].startswith("In log_b x = y"):
        item["stemUr"] = "اگر log_b x = y ہو تو اساس b کے لیے لازم ہے:"
    if item["stemEn"].startswith("In log_b (x) = y"):
        item["stemUr"] = "اگر log_b (x) = y ہو تو b ہے:"
    if item["stemEn"].startswith("The logarithm log_b x"):
        item["stemUr"] = "لوگارتھم log_b x صرف اس وقت تعریف شدہ ہوتا ہے جب:"
    if item["stemEn"].startswith("For any valid base b, log_b b"):
        item["stemUr"] = "کسی بھی درست اساس b کے لیے log_b b ="
    if item["stemEn"].startswith("For any valid base b, log_b 1"):
        item["stemUr"] = "کسی بھی درست اساس b کے لیے log_b 1 ="
    if "W′" in item["stemEn"] or "W'" in item["stemEn"]:
        item["stemUr"] = "اگر U انگریزی حروفِ تہجی کا سیٹ اور W حروفِ علت کا سیٹ ہو تو W′ سیٹ ہے:"
        item["optionsUr"] = ["حروفِ صحیح کا", "حروفِ علت کا", "تمام حروف کا", "کسی حرف کا نہیں"]
    if item["stemEn"].startswith("y =") and "x ≠3" in item["stemEn"] and "function" in item["stemEn"]:
        item["stemEn"] = "y = 1/(x−3), x ≠ 3 is a/an ........... function."
        item["stemUr"] = "y = 1/(x−3)، x ≠ 3 ایک ........... تفاعل ہے۔"
    if "2√3cm" in " ".join(item["optionsEn"]) or any(opt.startswith("2√") and "cm" in opt for opt in item["optionsEn"]):
        item["optionsEn"] = [re.sub(r"√\s*$", "", opt).strip() for opt in item["optionsEn"]]
        item["optionsUr"] = [
            "3 سینٹی میٹر",
            "20 سینٹی میٹر",
            "2√3 سینٹی میٹر",
            "4 سینٹی میٹر",
        ]
    if item["optionsEn"] and item["optionsEn"][1].startswith("√9"):
        item["optionsUr"] = [
            urdu if index != 1 else "√9 اصم ہے"
            for index, urdu in enumerate(item["optionsUr"])
        ]


def restore_audit_text(urdu: str, english: str) -> str:
    """Put back Urdu letters, symbols, and parentheses the clip audit found missing."""
    text = urdu or ""
    english = english or ""
    text = re.sub(r"=\?=\?+", "=?", text)
    text = text.replace("=؟=?", "=؟").replace("=?=؟", "=؟").replace("=؟=?", "=؟")
    text = text.replace("کاکانجوگیٹ", "کا کانجوگیٹ")
    text = text.replace("کتین شاخوں", "تین شاخوں")
    text = restore_logical_parens(text)
    if re.search(r"\b(?:called|In log)\b", text):
        log = re.search(r"log[₀₁₂₃₄₅₆₇₈₉]+\s*[^,]+=\s*[−\-]?\d+", english)
        quoted = re.search(r'"[^"]+"', english)
        if log and quoted:
            text = f'{log.group(0)} میں {quoted.group(0)} کو کہا جاتا ہے:'
    if "اور" not in text and text.count("{") >= 2:
        text = re.sub(r"(\})\s*,?\s*([A-Z]\s*=)", r"\1 اور \2", text, count=1)
    if re.search(r"cos\s*θ\s*\.\s*sec\s*θ", english) and ("sec θ" not in text or text.find("sec") < text.find("cos")):
        text = "cos θ.sec θ = .................؟"
    for label in re.findall(r"\b[A-Z]{4}\b", english):
        if label not in text and "چوکور" in text:
            text = text.replace("چوکور اور متشابہ", f"چوکور {label} اور متشابہ", 1) if label == "ABCD" else text
            if label == "EFGH" and "EFGH" not in text:
                text = text.replace("ABCD اور متشابہ", "ABCD اور EFGH متشابہ", 1)
                text = text.replace("ہیں۔ سے کا", "ہیں۔ ABCD سے EFGH کا", 1)
    if "Δ" in english and "Δ" not in text:
        for name in re.findall(r"Δ([A-Z]{3})", english):
            text = re.sub(rf"(?<![A-Za-zΔ]){name}(?![A-Za-z])", f"Δ{name}", text)
    if "∥" in english and "∥" not in text:
        pair = re.search(r"([A-Z]{2})\s*∥\s*([A-Z]{2})", english)
        if pair:
            left, right = pair.group(1), pair.group(2)
            text = re.sub(rf"{right}\s+{left}", f"{left} ∥ {right}", text, count=1)
            text = re.sub(rf"{left}\s+{right}", f"{left} ∥ {right}", text, count=1)
    if "Σ" in english and "Σ" not in text:
        for name in ("Σfx", "ΣFD", "Σf", "Σx", "ΣD"):
            if name in english:
                bare = name[1:]
                text = re.sub(rf"(?<![A-Za-zΣ]){re.escape(bare)}\b", name, text)
        text = re.sub(r"(\d+(?:\.\d+)?)\s*=\s*(Σ[A-Za-z]+)", r"\2 = \1", text)
    text = text.replace("bˣ√", "b√x").replace("b^x√", "b√x")
    return re.sub(r"\s+", " ", text).strip()


def restore_slope_fraction(option: str) -> str:
    """Write a slope coefficient as (−2/3)x, matching the stacked fraction on the page."""
    text = option or ""
    text = re.sub(r"y\s*=\s*\(([−\-]?\d+)\)/(\d+)x", r"y = (\1/\2)x", text)
    text = re.sub(r"y\s*=\s*\((\d+)/(\d+)\)x", r"y = (\1/\2)x", text)
    return text


def restore_set_labels(urdu: str, english: str) -> str:
    """Put A =, B =, and C = back when the Urdu line kept only the braces."""
    text = urdu or ""
    for letter, body in re.findall(r"\b([A-Z])\s*=\s*(\{[^{}]+\})", english or ""):
        compact = body.replace(" ", "")
        if re.search(rf"{letter}\s*=\s*\{{", text):
            continue
        match = re.search(r"\{[^{}]+\}", text)
        while match:
            if match.group(0).replace(" ", "") == compact:
                text = text[: match.start()] + f"{letter} = {body}" + text[match.end() :]
                break
            match = re.search(r"\{[^{}]+\}", text[match.end() :])
            if match:
                # The search above is relative; restart from the full string.
                break
        if not re.search(rf"{letter}\s*=\s*\{{", text):
            for found in re.finditer(r"\{[^{}]+\}", text):
                if found.group(0).replace(" ", "") == compact:
                    text = text[: found.start()] + f"{letter} = {body}" + text[found.end() :]
                    break
    return text


def rebuild_urdu_options(pdf: Path) -> dict[int, list[str]]:
    """Read Urdu options from the four printed columns, ignoring letters inside words."""
    doc = pymupdf.open(pdf)
    maps = BIO.font_maps(doc)
    rebuilt: dict[int, list[str]] = {}
    anchors = (("A", 0, 40), ("B", 180, 250), ("C", 370, 450), ("D", 560, 640))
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
            ]
            picked = []
            for letter, low, high in anchors:
                match = next(
                    (run for run in letters if run["text"] == letter and low <= run["x"] <= high),
                    None,
                )
                if match:
                    picked.append(match)
            if len(picked) != 4:
                continue
            letter_y = min(run["y"] for run in picked)
            edges = [picked[0]["x"] - 8]
            for right in picked[1:]:
                edges.append(right["x"] - 8)
            edges.append(picked[-1]["x"] + 220)
            bounds = list(zip(edges, edges[1:]))
            options = []
            for bound in bounds:
                cell = [
                    run
                    for run in urdu
                    if bound[0] <= run["x"] < bound[1] and letter_y + 0.6 <= run["y"] < next_y - 0.25
                ]
                options.append(PHY._join_urdu_option(cell).strip())
            rebuilt[number] = options
    return rebuilt


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)

    class _AnswerMap(dict):
        def __missing__(self, number: int) -> str:
            return "?"

    BIO.answer_key = lambda _path, _expected: _AnswerMap(key)
    PHY.answer_key = lambda _path: key
    chapter = BIO.extract_chapter(0, pdf=pdf, expected=expected)
    english = PHY.rebuild_english(pdf)
    urdu = PHY.rebuild_urdu(pdf)
    urdu_options = rebuild_urdu_options(pdf)
    formulas = rebuild_formulas(pdf)
    questions = []
    problems = []
    for item in chapter["questions"]:
        number = item["number"]
        if number not in key:
            continue
        rebuilt = english.get(number)
        if rebuilt and rebuilt.get("stemEn"):
            item["stemEn"] = rebuilt["stemEn"]
        if rebuilt and all(rebuilt.get("optionsEn") or []):
            item["optionsEn"] = rebuilt["optionsEn"]
        rebuilt_urdu = urdu.get(number)
        if rebuilt_urdu and rebuilt_urdu.get("stemUr") and re.search(r"[\u0600-\u06FF]", rebuilt_urdu["stemUr"]):
            item["stemUr"] = rebuilt_urdu["stemUr"]
        column_urdu = urdu_options.get(number) or []
        if len(column_urdu) == 4 and sum(1 for opt in column_urdu if opt.strip()) >= 3:
            item["optionsUr"] = column_urdu
        elif rebuilt_urdu and any(rebuilt_urdu.get("optionsUr") or []):
            merged_urdu = []
            for index, current in enumerate(item.get("optionsUr") or ["", "", "", ""]):
                candidate = rebuilt_urdu["optionsUr"][index] if index < len(rebuilt_urdu["optionsUr"]) else ""
                merged_urdu.append(candidate or current)
            item["optionsUr"] = merged_urdu
        formula = formulas.get(number) or {}
        formula_stem = trim_option_leak(formula.get("stemEn") or "", formula.get("optionsEn") or item["optionsEn"])
        if formula_stem and (
            _prefer_rebuild(formula_stem, item["stemEn"])
            or (_broken_math(item["stemEn"]) and not _broken_math(formula_stem))
            or (
                re.match(r"\d", formula_stem)
                and not re.match(r"\d", item["stemEn"] or "")
                and _letters(item["stemEn"]) in _letters(formula_stem)
            )
        ):
            item["stemEn"] = formula_stem
        item["stemEn"] = trim_option_leak(item["stemEn"], item["optionsEn"])
        if formula.get("optionsEn") and len(formula["optionsEn"]) == 4 and all(formula["optionsEn"]):
            item["optionsEn"] = [
                rebuilt
                if (
                    (_prefer_rebuild(rebuilt, current) or _broken_math(current))
                    and not _broken_math(rebuilt)
                )
                or (
                    rebuilt.strip()
                    and current.strip().startswith(rebuilt.strip())
                    and len(current.strip()) <= len(rebuilt.strip()) + 2
                )
                else current
                for rebuilt, current in zip(formula["optionsEn"], item["optionsEn"])
            ]
        stem_pairs = stacked_fractions(
            [span for span in _question_spans(pdf, number) if span["x"] < 320]
        )
        if _broken_math(item["stemEn"]) or "−/" in item["stemEn"]:
            item["stemEn"] = repair_stacked(item["stemEn"], stem_pairs)
        item["stemUr"] = repair_stacked(item["stemUr"], stacked_fractions(_question_spans(pdf, number)))
        item["stemUr"] = restore_minus(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_urdu_formula(item["stemUr"], item["stemEn"])
        formula = re.search(r"√\S+", item["stemEn"])
        if formula:
            digits = re.sub(r"\D", "", formula.group(0))
            if digits and formula.group(0) in item["stemUr"]:
                rest = item["stemUr"].replace(formula.group(0), " ")
                for token in re.findall(r"\d+", rest):
                    cursor = 0
                    matched = True
                    for char in token:
                        cursor = digits.find(char, cursor)
                        if cursor < 0:
                            matched = False
                            break
                        cursor += 1
                    if matched:
                        item["stemUr"] = item["stemUr"].replace(token, "", 1)
                item["stemUr"] = re.sub(r"\s+", " ", item["stemUr"]).strip()
        options_en = list(item["optionsEn"])
        options_ur = list(item["optionsUr"])
        for index in range(min(4, len(options_en))):
            pairs = stacked_fractions(_option_spans(pdf, number, index))
            options_en[index] = repair_stacked(options_en[index], pairs)
            if index < len(options_ur):
                options_ur[index] = repair_stacked(options_ur[index], pairs)
                options_ur[index] = restore_minus(options_ur[index], options_en[index])
                options_ur[index] = restore_urdu_formula(options_ur[index], options_en[index])
                if "√" in options_en[index] and "√" not in options_ur[index]:
                    formula_bits = re.findall(r"\d*√\d*", options_en[index])
                    urdu_digits = re.sub(r"\D", "", options_ur[index])
                    english_digits = re.sub(r"\D", "", options_en[index])
                    if formula_bits and urdu_digits == english_digits:
                        rebuilt = options_ur[index]
                        for bit in formula_bits:
                            digits = re.sub(r"\D", "", bit)
                            if digits and digits in rebuilt:
                                rebuilt = rebuilt.replace(digits, bit, 1)
                        options_ur[index] = rebuilt
                    elif not re.search(r"[\u0600-\u06FF]", options_ur[index]):
                        options_ur[index] = options_en[index]
                if _formula_only(options_en[index]) and (
                    not options_ur[index].strip()
                    or lost_math(options_en[index], options_ur[index])
                    or not re.search(r"[\u0600-\u06FF]", options_ur[index])
                ):
                    options_ur[index] = options_en[index]
        item["optionsEn"] = [PHY.tidy_formula(opt) for opt in options_en]
        item["optionsUr"] = [PHY.tidy_formula(opt) if opt else options_en[i] for i, opt in enumerate(options_ur)]
        item["stemEn"] = close_radical_scope(PHY.tidy_formula(item["stemEn"]))
        item["stemEn"] = re.sub(r"\b(of|is)(?=[²³¹⁰⁴⁵⁶⁷⁸⁹]*√)", r"\1 ", item["stemEn"])
        item["optionsEn"] = [close_radical_scope(opt) for opt in item["optionsEn"]]
        item["optionsEn"] = [clean_option(opt, item["stemEn"]) for opt in item["optionsEn"]]
        item["optionsUr"] = [clean_option(opt, item["stemEn"]) for opt in item["optionsUr"]]
        item["stemUr"] = PHY.repair_urdu_formula(item["stemUr"], item["stemEn"])
        item["stemUr"] = PHY.restore_urdu_numbers(item["stemUr"], item["stemEn"])
        item["stemUr"] = PHY.repair_reversed_powers(item["stemUr"], item["stemEn"])
        pretty = re.search(r"10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+", item["stemEn"])
        if pretty and pretty.group(0) not in item["stemUr"]:
            item["stemUr"] = re.sub(r"(?<!\d)10\d+(?!\d)", pretty.group(0), item["stemUr"], count=1)
            item["stemUr"] = re.sub(r"(?<!\d)\d+01(?!\d)", pretty.group(0), item["stemUr"], count=1)
        item["optionsUr"] = [
            PHY.repair_reversed_powers(urdu_opt, english_opt)
            for urdu_opt, english_opt in zip(item["optionsUr"], item["optionsEn"])
        ]
        item["stemUr"] = restore_urdu_formula(item["stemUr"], item["stemEn"])
        item["stemUr"] = repair_urdu_math(item["stemUr"], item["stemEn"])
        if "mantissa" in item["stemEn"].lower() or "مینٹیسا" in item["stemUr"]:
            item["optionsEn"] = [_bar_mantissa(opt) for opt in item["optionsEn"]]
            item["optionsUr"] = [_bar_mantissa(opt) for opt in item["optionsUr"]]
        for index, english_opt in enumerate(item["optionsEn"]):
            urdu_opt = item["optionsUr"][index]
            urdu_opt = re.sub(r"^\d+(?=[\u0600-\u06FF])", "", urdu_opt).strip()
            item["optionsUr"][index] = urdu_opt
            if not re.search(r"[\u0600-\u06FF]", urdu_opt) or _broken_math(urdu_opt):
                item["optionsUr"][index] = english_opt
        item["optionsEn"] = [
            re.sub(r"^∠\s*", "", re.sub(r"\)\s*(\d)/(\d)\b", r")^(\1/\2)", opt)).strip()
            for opt in item["optionsEn"]
        ]
        item["optionsEn"] = [re.sub(r"(?:\s*∘){2,}", "∘", opt).strip() for opt in item["optionsEn"]]
        item["optionsUr"] = [re.sub(r"(?:\s*∘){2,}", "∘", opt).strip() for opt in item["optionsUr"]]
        if re.search(r"x", item["stemEn"]):
            item["optionsEn"] = [
                re.sub(r"\s+x$", "", opt) if re.fullmatch(r"[A-Z][A-Za-z]+\s+x", opt) else opt
                for opt in item["optionsEn"]
            ]
        item["optionsEn"] = [clean_option(opt, item["stemEn"]) for opt in item["optionsEn"]]
        item["optionsUr"] = [clean_option(opt, item["stemEn"]) for opt in item["optionsUr"]]
        for index, option in enumerate(item["optionsEn"]):
            if re.search(r"/,|,\s*/|\d\s+\d/", option):
                rebuilt = repair_option_fractions(_option_spans(pdf, number, index))
                if rebuilt:
                    item["optionsEn"][index] = rebuilt
                    if not re.search(r"[\u0600-\u06FF]", item["optionsUr"][index]):
                        item["optionsUr"][index] = rebuilt
        item["stemUr"] = repair_urdu_side(item["stemUr"], item["stemEn"])
        item["optionsUr"] = [
            repair_urdu_side(urdu, english) if re.search(r"[\u0600-\u06FF]", urdu) else english
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        item["stemUr"] = close_radical_scope(item["stemUr"])
        if re.search(r"\d/\d|√", item["stemUr"]):
            item["stemUr"] = re.sub(r"\s+[⁰¹²³⁴⁵⁶⁷⁸⁹]\s+", " ", item["stemUr"])
        item["optionsUr"] = [
            english if not re.search(r"[\u0600-\u06FF]", urdu) else urdu
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        if "×" in item["stemEn"] and "×" not in item["stemUr"] and re.search(r"\d", item["stemUr"]):
            item["stemUr"] = item["stemUr"].replace(" 10", " × 10", 1) if " 10" in item["stemUr"] else item["stemUr"]
        item["stemEn"] = restore_letter_powers(item["stemEn"], item["stemEn"])
        item["stemUr"] = restore_letter_powers(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_scientific_urdu(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_reversed_algebra(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_set_labels(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_set_order(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_urdu_measures(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_formula_urdu(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_urdu_inequalities(item["stemUr"], item["stemEn"])
        item["stemEn"] = item["stemEn"].replace("bˣ√", "b√x").replace("b^x√", "b√x")
        item["stemUr"] = restore_audit_text(item["stemUr"], item["stemEn"])
        item["optionsEn"] = [restore_slope_fraction(opt.replace("bˣ√", "b√x")) for opt in item["optionsEn"]]
        item["optionsUr"] = [
            restore_slope_fraction(restore_audit_text(opt, english))
            for opt, english in zip(item["optionsUr"], item["optionsEn"])
        ]
        if _formula_only(item["stemEn"]) or re.search(r"\^\(|ⁿ√|\d/\d", item["stemEn"]):
            urdu_ready = re.search(r"[\u0600-\u06FF]{3,}", item["stemUr"]) and not re.search(
                r"\b(?:called|In log)\b", item["stemUr"]
            )
            if (not urdu_ready) and (
                lost_math(item["stemEn"], item["stemUr"]) or re.search(r"[A-Za-z][₀₁₂₃₄₅₆₇₈₉]\d|\(\s*¹", item["stemUr"])
            ):
                words = re.sub(r"[A-Za-z0-9√^=+\-−/().,πθ∠{}:<>≤≥∧|×·]+", " ", item["stemUr"])
                words = re.sub(r"\s+", " ", words).strip()
                formula = re.sub(r"\b(?:is equal to|is the)\b:?", "", item["stemEn"]).strip(" :")
                if words:
                    item["stemUr"] = f"{formula} {words}".strip()
        item["stemUr"] = re.sub(r"(?<![A-Za-z0-9])x,\s*(?=\d|x)", "", item["stemUr"])
        item["optionsEn"] = [
            opt.replace("(x−x₁)/1", "(x−x₁)/l").replace("(z−z₁)/1", "(z−z₁)/n")
            if "symmetric" in item["stemEn"] or "/m=" in opt.replace(" ", "")
            else opt
            for opt in item["optionsEn"]
        ]
        item["optionsUr"] = [
            opt.replace("(x−x₁)/1", "(x−x₁)/l").replace("(z−z₁)/1", "(z−z₁)/n")
            if "/m=" in opt.replace(" ", "")
            else opt
            for opt in item["optionsUr"]
        ]
        equation = re.search(r"y\s*=\s*[0-9]+(?:\s*[·.]\s*[0-9]+)?[ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]?", item["stemEn"])
        if equation and "·" in item["stemEn"]:
            equation = re.search(r"y\s*=\s*[0-9]+\s*·\s*[0-9]+[ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]", item["stemEn"]) or equation
        power_eq = re.search(r"[0-9]+[ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]\s*=\s*[0-9]+", item["stemEn"])
        if power_eq and power_eq.group(0).replace(" ", "") not in item["stemUr"].replace(" ", ""):
            latin = re.search(r"[0-9ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ=]+", item["stemUr"])
            if latin:
                item["stemUr"] = item["stemUr"].replace(latin.group(0), power_eq.group(0), 1)
        if equation and equation.group(0).replace(" ", "") not in item["stemUr"].replace(" ", ""):
            latin = re.search(r"[0-9A-Za-zᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ=.\s]{3,}", item["stemUr"])
            if latin and "y" in latin.group(0):
                blank = " ......" if "......" in item["stemEn"] or "......" in item["stemUr"] else ""
                item["stemUr"] = item["stemUr"].replace(latin.group(0), equation.group(0) + blank + " ", 1)
        for value in re.findall(r"x\s*=\s*([0-9]+)", item["stemEn"]):
            item["stemUr"] = re.sub(rf"[0-9]+[ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]\s*=\s*x", f"x = {value}", item["stemUr"])
            item["stemUr"] = re.sub(rf"{value}\s*=\s*x\b", f"x = {value}", item["stemUr"])
        rebuilt_options = (formulas.get(number) or {}).get("optionsEn") or []
        if len(rebuilt_options) == 4:
            item["optionsEn"] = [
                rebuilt.strip()
                if current.strip() != rebuilt.strip()
                and current.strip().startswith(rebuilt.strip())
                and re.fullmatch(r"\s*[A-Za-zᵃ-ᶻ]", current.strip()[len(rebuilt.strip()) :])
                else current
                for current, rebuilt in zip(item["optionsEn"], rebuilt_options)
            ]
        item["stemUr"] = restore_audit_text(item["stemUr"], item["stemEn"])
        item["optionsEn"] = [restore_slope_fraction(opt) for opt in item["optionsEn"]]
        item["optionsUr"] = [restore_slope_fraction(opt) for opt in item["optionsUr"]]
        repair_clip_item(item)
        item["answer"] = key[number]
        reasons = []
        if not item["stemEn"].strip() or not item["stemUr"].strip():
            reasons.append("empty stem")
        if len(item["optionsEn"]) != 4 or any(not str(opt).strip() for opt in item["optionsEn"]):
            reasons.append("incomplete options")
        elif len(set(opt.strip() for opt in item["optionsEn"])) < 4:
            reasons.append("identical options")
        if len(item["optionsUr"]) != 4 or any(not str(opt).strip() for opt in item["optionsUr"]):
            reasons.append("incomplete urdu options")
        elif len(set(opt.strip() for opt in item["optionsUr"])) < 4:
            reasons.append("identical urdu options")
        if lost_math(item["stemEn"], item["stemUr"]):
            # A prose Urdu stem may name the operation in words. Drop only when the
            # Urdu side is itself a formula and lost the English structure.
            if not re.search(r"[\u0600-\u06FF]{4,}", item["stemUr"]):
                reasons.append("lost formula")
        for english_opt, urdu_opt in zip(item["optionsEn"], item["optionsUr"]):
            if lost_math(english_opt, urdu_opt) and not re.search(r"[\u0600-\u06FF]", urdu_opt):
                reasons.append("lost formula")
                break
        if re.search(r"/1¹|/m¹|\(x−x\)|\(y−y\)|\(z−z\)|/for:", " ".join([item["stemEn"], item["stemUr"], *item["optionsEn"]])):
            reasons.append("lost subscript")
        item["stemUr"] = re.sub(r"\s+\b(?:is|of|the)\b(?=\s|$)", " ", item["stemUr"]).strip()
        if re.search(r"\b(?:of|is|the|with|called)\b", item["stemUr"]) and re.search(r"[\u0600-\u06FF]", item["stemUr"]):
            # Chapter pages print the set-builder itself in English on the Urdu side.
            if not re.search(r"\{x\s*:", item["stemUr"]):
                reasons.append("english leaked into urdu")
        if "Δ" in item["stemEn"] and "Δ" not in item["stemUr"]:
            reasons.append("lost triangle")
        if "∥" in item["stemEn"] and "∥" not in item["stemUr"]:
            reasons.append("lost parallel")
        if "Σ" in item["stemEn"] and "Σ" not in item["stemUr"]:
            reasons.append("lost sigma")
        if restore_logical_parens(item["stemUr"]) != item["stemUr"]:
            reasons.append("reversed parentheses")
        if any(re.search(r"y\s*=\s*\([−\-]?\d+\)/\d+x", opt) for opt in item["optionsEn"]):
            reasons.append("ambiguous slope fraction")
        if "mc²" in item["stemUr"] or re.search(r"(?<![\d)])\d+[−-](?![\d(√])", item["stemUr"]):
            reasons.append("reversed urdu formula")
        if re.search(r"\bisn\b|\bs²co\b", item["stemUr"]):
            reasons.append("reversed urdu formula")
        if "π" in item["stemEn"] and "π" not in item["stemUr"] and re.search(r"\d", item["stemUr"]):
            reasons.append("lost pi")
        if re.search(r"log[₀₁₂₃₄₅₆₇₈₉ₐ]", item["stemEn"]) and not re.search(r"log[₀₁₂₃₄₅₆₇₈₉ₐ]", item["stemUr"]):
            reasons.append("lost log subscript")
        if ("∪" in item["stemEn"] or "∩" in item["stemEn"]) and "∪" not in item["stemUr"] and "∩" not in item["stemUr"]:
            reasons.append("lost set operator")
        depth = 0
        reversed_set = False
        for char in item["stemUr"]:
            if char == "{":
                depth += 1
            elif char == "}":
                if depth == 0:
                    reversed_set = True
                    break
                depth -= 1
        if reversed_set or depth != 0:
            reasons.append("reversed set")
        if re.search(r"√\(\s*[+)]", item["stemUr"]) or re.search(r"√\(\s*\)", item["stemUr"]):
            reasons.append("broken radical")
        if item["stemUr"].count("(") != item["stemUr"].count(")") and re.search(r"√|/", item["stemUr"]):
            reasons.append("broken radical")
        if ("∞" in item["stemEn"]) and "∞" not in item["stemUr"]:
            reasons.append("lost infinity")
        if re.search(r"\d/\d", item["stemEn"]) and re.search(r"x¹|/21|1/21", item["stemUr"]):
            reasons.append("lost fraction")
        if re.search(r"–/|[A-Za-z][₀₁₂₃₄₅₆₇₈₉]\d|\(\s*¹\s*\)|√[a-z]\s+[a-z](?:\s|$)", item["stemEn"]):
            reasons.append("broken formula")
        if any(re.search(r"/,|,\s*/", opt) for opt in item["optionsEn"]):
            reasons.append("broken formula")
        if re.search(r"\d/\d[A-Za-z]", item["stemEn"]):
            reasons.append("glued fraction")
        if re.search(r"[A-Za-z]\d/\d", item["stemEn"] + " " + item["stemUr"]):
            reasons.append("flat exponent")
        if any(re.search(r"∠[A-Z]{3}/∠", opt) for opt in item["optionsEn"] + item["optionsUr"]):
            reasons.append("broken angle")
        if any(
            re.fullmatch(r"−?\d+(?:\.\d+)?", english.strip()) and not re.search(r"\d", urdu)
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ):
            reasons.append("lost urdu number")
        if re.search(r"\b(?:value of|at x|indices|becomes|exponent)\b", item["stemUr"]):
            reasons.append("english leaked into urdu")
        if re.search(r"\(x−x/", " ".join(item["optionsEn"])):
            reasons.append("lost subscript")
        if any(re.search(r"[A-Za-z]{4,}.+:\s*\d", opt) for opt in item["optionsEn"]):
            reasons.append("option leaked stem")
        if any(re.fullmatch(r"\d+(?:\.\d+)?\s+[a-z]", opt.strip()) for opt in item["optionsEn"]):
            reasons.append("option leaked letter")
        if any(re.fullmatch(r"[a-z]{2}\s*=", opt.strip()) for opt in item["optionsEn"]):
            reasons.append("lost superscript")
        if re.search(r"[0-9][ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]", item["stemEn"]) and not re.search(
            r"[0-9][ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ]", item["stemUr"]
        ):
            reasons.append("lost superscript")
        if re.search(r"×\s*10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]", item["stemEn"]) and not re.search(
            r"10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]", item["stemUr"]
        ):
            reasons.append("lost scientific notation")
        if any(re.search(r"\s[–−-]$", opt) and opt.strip() not in {"-", "−", "–"} for opt in item["optionsEn"]):
            reasons.append("trailing dash")
        painted_urdu = urdu_options.get(number) or []
        if any(
            re.search(r"[A-Za-z]{4,}", english)
            and opt.strip() == english.strip()
            and index < len(painted_urdu)
            and re.search(r"[\u0600-\u06FF]", painted_urdu[index])
            for index, (english, opt) in enumerate(zip(item["optionsEn"], item["optionsUr"]))
        ):
            reasons.append("urdu option stayed english")
        if item["answer"] not in LETTERS:
            reasons.append("missing answer")
        item["valid"] = not reasons
        item["reasons"] = reasons
        if reasons:
            problems.append(f"q{number}: {', '.join(reasons)}")
        questions.append(item)
    return {"questions": questions, "problems": problems, "expected": expected}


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
        pdf = pdf_path(pdf_dir, number)
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": slug,
                "pdf": f"Maths/{pdf.name}",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
        print(
            f"ch{number}: {len(valid)}/{extracted['expected']} dropped {extracted['expected'] - len(valid)}",
            file=sys.stderr,
        )
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Mathematics)",
        "subject": "Mathematics",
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
