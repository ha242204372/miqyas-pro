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
        if span["size"] > 8.2 or not re.fullmatch(r"\d", token):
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
            host["text"] = token.translate(_SUP) + host["text"].lstrip()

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
    letters = [span for span in spans if span["text"].strip() in LETTERS and span["size"] >= 8]
    if len(letters) < 4:
        return []
    ordered = sorted(letters, key=lambda span: span["x"])[:4]
    letter = ordered[index]
    x0 = letter["x"]
    x1 = ordered[index + 1]["x"] - 2 if index + 1 < len(ordered) else 590
    letter_y = min(span["y"] for span in ordered)
    return [span for span in spans if x0 <= span["x"] < x1 and span["y"] >= letter_y - 2]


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
            and abs(((other["x"] + other["x1"]) / 2) - ((span["x"] + span["x1"]) / 2)) <= 8
            and re.fullmatch(r"[\d√×xX+\-−().]+", other["text"].strip())
        ]
        if not below:
            continue
        partner = min(below, key=lambda other: other["y"])
        pairs.append((span["text"].strip(), partner["text"].strip()))
    return pairs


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
    match = re.fullmatch(r"\s*[−–-]\s*(\d)(\.\d+)\s*", text or "")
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
        re.search(r"/\s*[–−-]|−/|\+/|√/|is/|=\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]|√\d{3}|[⁰¹²³⁴⁵⁶⁷⁸⁹][₀₁₂₃₄₅₆₇₈₉]|⁻/|/\d\)|x⁻¹/", value)
        or "θ−" in value
        or re.search(r"\d\s*/\s*$", value)
        or value.startswith("with rational")
        or re.search(r"^\d+\s+\d", value)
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
    marks = len(re.findall(r"[/√^()]|[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉⁻]", text))
    old_marks = len(re.findall(r"[/√^()]|[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉⁻]", current))
    letters_ok = (not current_letters) or current_letters in rebuilt_letters or rebuilt_letters in current_letters
    if "/" in text and "/" not in current and letters_ok and len(text) <= len(current) + 24:
        return True
    if marks > old_marks and letters_ok and len(text) <= len(current) + 24:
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
        if rebuilt_urdu and any(rebuilt_urdu.get("optionsUr") or []):
            merged_urdu = []
            for index, current in enumerate(item.get("optionsUr") or ["", "", "", ""]):
                candidate = rebuilt_urdu["optionsUr"][index] if index < len(rebuilt_urdu["optionsUr"]) else ""
                merged_urdu.append(candidate or current)
            item["optionsUr"] = merged_urdu
        formula = formulas.get(number) or {}
        if formula.get("stemEn") and (
            _prefer_rebuild(formula["stemEn"], item["stemEn"])
            or (
                re.match(r"\d", formula["stemEn"])
                and not re.match(r"\d", item["stemEn"] or "")
                and _letters(item["stemEn"]) in _letters(formula["stemEn"])
            )
        ):
            item["stemEn"] = formula["stemEn"]
        if formula.get("optionsEn") and len(formula["optionsEn"]) == 4 and all(formula["optionsEn"]):
            item["optionsEn"] = [
                rebuilt if (_prefer_rebuild(rebuilt, current) or _broken_math(current)) and not _broken_math(rebuilt) else current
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
        item["stemEn"] = PHY.tidy_formula(item["stemEn"])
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
        if re.search(r"\d/\d|√", item["stemUr"]):
            item["stemUr"] = re.sub(r"\s+[⁰¹²³⁴⁵⁶⁷⁸⁹]\s+", " ", item["stemUr"])
        item["optionsUr"] = [
            english if not re.search(r"[\u0600-\u06FF]", urdu) else urdu
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        if "×" in item["stemEn"] and "×" not in item["stemUr"] and re.search(r"\d", item["stemUr"]):
            item["stemUr"] = item["stemUr"].replace(" 10", " × 10", 1) if " 10" in item["stemUr"] else item["stemUr"]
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
