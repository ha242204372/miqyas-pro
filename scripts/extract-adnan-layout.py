#!/usr/bin/env python3
"""Deterministic layout parser for Adnan Sheeraz Class 9 MCQ papers.

Biology papers keep the dedicated extractor. This module handles the rest of
the same family: bilingual maths/science, English-only, and Urdu-only layouts.
It never invents missing text. Unreadable rows stay empty and are flagged.
"""

from __future__ import annotations

import importlib.util
import re
import unicodedata
from pathlib import Path

import sys

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

LETTERS = "ABCD"
OPTION_SET = set(LETTERS)
SUPER = str.maketrans("0123456789+-=()", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾")
SUB = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")
HEADER_RE = re.compile(r"ADNAN\s+SHEERAZ", re.I)
SUBJECT_RE = re.compile(r"9\s*\(([^)]+)\)")
PAIR_RE = re.compile(r"(?<!\d)(\d{1,3})\s*([A-Da-d])\b")
LINE_PAIR_RE = re.compile(r"^\s*(\d{1,3})\s+([A-Da-d])\s*$")


def _load_biology():
    path = Path(__file__).with_name("extract-biology-mcqs.py")
    spec = importlib.util.spec_from_file_location("extract_biology_mcqs", path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load_biology()


SCRIPT_CHARS = set("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")


def sanitize_text(value: str) -> str:
    cleaned = []
    for char in value:
        code = ord(char)
        if 0xD800 <= code <= 0xDFFF:
            continue
        if code in (0x200B, 0xFEFF, 0x200E, 0x200F, 0x00AD):
            continue
        cleaned.append(char)
    # NFKC turns superscripts into plain digits. Keep script glyphs intact.
    text = "".join(char if char in SCRIPT_CHARS else unicodedata.normalize("NFKC", char) for char in cleaned)
    return re.sub(r"[ \t]+", " ", text.replace("\xa0", " ")).strip()


def sanitize_obj(value):
    if isinstance(value, str):
        return sanitize_text(value)
    if isinstance(value, list):
        return [sanitize_obj(item) for item in value]
    if isinstance(value, dict):
        return {key: sanitize_obj(item) for key, item in value.items()}
    return value


def is_arabic(text: str) -> bool:
    return bool(re.search(r"[\u0600-\u06FF]", text))


def is_latin(text: str) -> bool:
    return bool(re.search(r"[A-Za-z]", text))


def page_spans(page: pymupdf.Page) -> list[dict]:
    spans = []
    data = page.get_text("dict")
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = span.get("text") or ""
                if not text.strip():
                    continue
                bbox = span.get("bbox") or [0, 0, 0, 0]
                spans.append(
                    {
                        "text": text,
                        "x": float(bbox[0]),
                        "y": float(bbox[1]),
                        "x1": float(bbox[2]),
                        "y1": float(bbox[3]),
                        "size": float(span.get("size") or 0),
                        "font": str(span.get("font") or ""),
                        "flags": int(span.get("flags") or 0),
                    }
                )
    return spans


def is_bold_number(span: dict) -> bool:
    text = span["text"].strip()
    if not re.fullmatch(r"\d{1,3}", text):
        return False
    # Answer-key numbers are Calibri-Bold. Question numbers use Arial-Bold or SegoeUI-Bold.
    if "Calibri" in span["font"]:
        return False
    if "Bold" not in span["font"]:
        return False
    if span["size"] < 8 or span["size"] > 12.5:
        return False
    return span["x"] < 36 or span["x"] > 530


def question_anchors(spans: list[dict], page_height: float) -> list[dict]:
    found: dict[int, dict] = {}
    for span in spans:
        if span["y"] > page_height - 18:
            continue
        if not is_bold_number(span):
            continue
        number = int(span["text"].strip())
        if number < 1 or number > 200:
            continue
        current = found.get(number)
        if current is None or span["x"] < current["x"]:
            found[number] = {"n": number, "x": span["x"], "y": span["y"]}
    return [found[key] for key in sorted(found)]


ENGLISH_RIGHT = 340.0


def stem_line_ys(spans: list[dict], y0: float, y1: float) -> list[float]:
    """Stem lines start at the left text margin. Option lines start inside a column."""
    found = []
    for span in spans:
        if not (y0 <= span["y"] < y1):
            continue
        if span["x"] >= 33 or span["x"] < 20:
            continue
        if span["text"].strip() in OPTION_SET or is_bold_number(span):
            continue
        if "Nastaleeq" in span["font"] or "Jameel" in span["font"]:
            continue
        found.append(span["y"])
    return found


def option_band_top(spans: list[dict], letters: list[dict], y0: float, y1: float) -> float:
    """Top of the option row, including wrapped option lines above the A marker."""
    if len(letters) != 4:
        return y0 + 16
    letter_y = min(span["y"] for span in letters)
    stem_ys = stem_line_ys(spans, y0, y1)
    tops = []
    for span in spans:
        text = span["text"].strip()
        if not text or text in OPTION_SET or is_bold_number(span):
            continue
        if not (letter_y - 28 <= span["y"] <= letter_y + 3):
            continue
        if span["x"] < 33 or span["x"] > 590:
            continue
        if "Nastaleeq" in span["font"] or "Jameel" in span["font"]:
            continue
        if any(abs(span["y"] - stem_y) <= 4.6 for stem_y in stem_ys):
            continue
        if stem_ys and span["y"] < max(stem_ys) + 7:
            continue
        tops.append(span["y"])
    if not tops:
        return letter_y - 2
    return min(tops) - 1.2


def option_letters(spans: list[dict], y0: float, y1: float) -> list[dict]:
    letters = []
    for span in spans:
        text = span["text"].strip()
        if text not in OPTION_SET:
            continue
        if "Bold" not in span["font"] or span["size"] > 12:
            continue
        if y0 - 2 <= span["y"] <= y1:
            letters.append(span)
    letters.sort(key=lambda span: (span["y"], span["x"]))
    picked = []
    for letter in LETTERS:
        match = next((span for span in letters if span["text"].strip() == letter and span not in picked), None)
        if match:
            picked.append(match)
    return picked


def column_bounds(letters: list[dict], rtl: bool) -> list[tuple[float, float]]:
    visual = sorted(letters, key=lambda span: span["x"])
    if len(visual) != 4:
        xs = [0, 150, 300, 450, 600]
        bands = list(zip(xs, xs[1:]))
        return list(reversed(bands)) if rtl else bands
    # Option text starts after its letter and stops before the next letter.
    # A midpoint split drops stacked fractions that sit just right of centre.
    edges = [visual[0]["x"] - 4]
    for right in visual[1:]:
        edges.append(right["x"] - 2)
    edges.append(visual[-1]["x"] + 160)
    bands = list(zip(edges, edges[1:]))
    # RTL papers print D C B A from left to right. Index 0 stays option A.
    return list(reversed(bands)) if rtl else bands


def latinish_span(span: dict) -> bool:
    font = span["font"]
    if "Nastaleeq" in font or "Jameel" in font:
        return False
    text = span["text"]
    if is_arabic(text) and not is_latin(text) and not re.search(r"[0-9=+\-−<>≤≥πθ×÷/]", text):
        return False
    return True


def _join_math_line(items: list[dict]) -> str:
    if not items:
        return ""
    sizes = sorted(span["size"] for span in items if span["size"] >= 9)
    baseline_size = sizes[len(sizes) // 2] if sizes else 11.0
    baseline_y = sorted(span["y"] for span in items if span["size"] >= baseline_size - 0.6)
    base_y = baseline_y[len(baseline_y) // 2] if baseline_y else items[0]["y"]

    used = set()
    pieces: list[tuple[float, str]] = []
    ordered = sorted(items, key=lambda span: (span["x"], span["y"]))
    for index, span in enumerate(ordered):
        if index in used:
            continue
        text = span["text"].replace("\xa0", " ").replace("−", "-")
        below = None
        above = None
        for other_index, other in enumerate(ordered):
            if other_index == index or other_index in used:
                continue
            if not _fraction_token(span["text"]) or not _fraction_token(other["text"]):
                continue
            if _x_overlap(span, other) and 5 <= other["y"] - span["y"] <= 12:
                below = other_index
                break
            if _x_overlap(span, other) and 5 <= span["y"] - other["y"] <= 12:
                above = other_index
        if above is not None and below is None and span["size"] <= baseline_size + 0.4:
            numer = ordered[above]["text"].strip()
            denom = text.strip()
            if numer and denom:
                pieces.append((ordered[above]["x"], f"{numer}/{denom}"))
                used.add(index)
                used.add(above)
                continue
        if below is not None and span["size"] <= baseline_size + 0.4:
            denom = ordered[below]["text"].strip().translate(SUPER) if ordered[below]["flags"] & 1 else ordered[below]["text"].strip()
            numer = text.strip().translate(SUPER) if span["flags"] & 1 and not re.search(r"\d", text) else text.strip()
            # A stacked pair is a fraction even when the PDF marks the numerator as superscript.
            if numer and denom:
                pieces.append((span["x"], f"{numer}/{denom}"))
                used.add(index)
                used.add(below)
                continue
        small = span["size"] <= baseline_size * 0.88
        raised = span["y"] <= base_y - 1.0 or bool(span["flags"] & 1)
        superscript = (not span.get("fraction_part")) and small and raised and span["y"] < base_y + 1.5
        subscript = span.get("script") == "sub" or ((not superscript) and small and span["y"] >= base_y + 2.4)
        if superscript:
            pieces.append((span["x"], text.strip().translate(SUPER)))
            used.add(index)
            continue
        if subscript:
            pieces.append((span["x"], text.strip().translate(SUB)))
            used.add(index)
            continue
        pieces.append((span["x"], text))
        used.add(index)

    pieces.sort(key=lambda item: item[0])
    out = ""
    prev_x = None
    for x, text in pieces:
        if prev_x is not None and x - prev_x > 8 and out and not out.endswith(" ") and not text.startswith(" "):
            out += " "
        elif out and not out.endswith((" ", "(", "/", "√")) and text[:1] in "([√":
            out += " "
        out += text
        prev_x = x + max(len(text), 1) * 4.0
    out = out.replace("−", "-")
    out = re.sub(r"(\d)\.\s+(\d)", r"\1.\2", out)
    out = re.sub(r"\s+", " ", out).strip()
    out = re.sub(r"\s+([,.:;?!])", r"\1", out)
    out = re.sub(r"([,;:])(\S)", r"\1 \2", out)
    out = re.sub(r"(\d)\s*-\s*([⁰¹²³⁴⁵⁶⁷⁸⁹]+)", r"\1⁻\2", out)
    out = re.sub(r"(10)\s+([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)", r"\1\2", out)
    out = re.sub(r"(×\s*10)\s+([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+)", r"\1\2", out)
    out = re.sub(r"(?:^|\s)[⁻-](?=\s|$)", " ", out)
    return sanitize_text(out)


def _fraction_token(text: str) -> bool:
    token = text.strip()
    if not token or token in {"[", "]", "(", ")", "{", "}", ",", ".", ":", ";"}:
        return False
    return len(token) <= 6 and bool(re.fullmatch(r"[0-9A-Za-zπθαβγ+\-=()./]+", token.replace("−", "-")))


def _x_overlap(left: dict, right: dict) -> bool:
    if abs(left["x"] - right["x"]) <= 4:
        return True
    return min(left["x1"], right["x1"]) - max(left["x"], right["x"]) >= 1.5


def join_latin_math(spans: list[dict]) -> str:
    items = [span for span in spans if latinish_span(span) and span["text"].strip()]
    if not items:
        return ""
    # Keep wrapped stem lines in top-to-bottom order. A pure x-sort splices
    # the second line into the first.
    ordered = sorted(items, key=lambda span: (span["y"], span["x"]))
    lines: list[list[dict]] = []
    for span in ordered:
        host = None
        for line in lines:
            line_y = sum(item["y"] for item in line) / len(line)
            # Keep a denominator on its own line so it is not read as a subscript.
            if abs(span["y"] - line_y) <= 3.4:
                host = line
                break
            # A log base sits just below and just after "log".
            host_span = max((item for item in line if item["x1"] <= span["x"] + 1.5), key=lambda item: item["x1"], default=None)
            if (
                host_span is not None
                and re.fullmatch(r"[0-9+\-−]{1,3}", span["text"].strip())
                and span["size"] <= 8.6
                and 2.0 < span["y"] - host_span["y"] <= 7.5
                and -1 <= span["x"] - host_span["x1"] <= 4
            ):
                span = {**span, "script": "sub"}
                host = line
                break
            if (
                host_span is not None
                and re.fullmatch(r"[0-9+\-−]{1,3}", span["text"].strip())
                and span["size"] <= 8.6
                and 1.0 < host_span["y"] - span["y"] <= 6
                and -1 <= span["x"] - host_span["x1"] <= 4
            ):
                span = {**span, "script": "super"}
                host = line
                break
            if (
                host_span is not None
                and re.fullmatch(r"\d{1,2}", span["text"].strip())
                and span["size"] <= 8.5
                and 3.2 < span["y"] - line_y <= 8
                and 0 <= span["x"] - host_span["x1"] <= 8
                and host_span["text"].strip().endswith("log")
            ):
                span = {**span, "script": "sub"}
                host = line
                break
        if host is None:
            lines.append([span])
        else:
            host.append(span)
    lines.sort(key=lambda line: sum(item["y"] for item in line) / len(line))
    for upper, lower in zip(lines, lines[1:]):
        if not _is_denominator_line(upper, lower):
            continue
        for item in lower:
            item["fraction_part"] = True
        upper_base = sorted(item["y"] for item in upper)[len(upper) // 2]
        for item in upper:
            raised_script = bool(item["flags"] & 1) or (item["size"] <= 8.2 and item["y"] <= upper_base - 0.8)
            if raised_script:
                continue
            if _fraction_token(item["text"]) and any(_x_overlap(item, low) or abs(item["x"] - low["x"]) <= 6 for low in lower):
                item["fraction_part"] = True
    parts: list[str] = []
    index = 0
    while index < len(lines):
        current = lines[index]
        nxt = lines[index + 1] if index + 1 < len(lines) else None
        if nxt and _is_denominator_line(current, nxt):
            parts.append(_fraction_from_lines(current, nxt))
            index += 2
            continue
        parts.append(_join_math_line(current))
        index += 1
    return sanitize_text(" ".join(part for part in parts if part))


def _line_y(line: list[dict]) -> float:
    return sum(item["y"] for item in line) / len(line)


def _math_only(line: list[dict]) -> bool:
    return all(_fraction_token(item["text"]) or item["text"].strip() in {"=", "+", "-", "−", "×"} or not re.search(r"[A-Za-z]{4,}", item["text"]) for item in line)


def _is_denominator_line(upper: list[dict], lower: list[dict]) -> bool:
    gap = _line_y(lower) - _line_y(upper)
    if not (4.5 <= gap <= 12):
        return False
    if not all(_fraction_token(item["text"]) or item["text"].strip() in {"(", ")"} for item in lower):
        return False
    return any(_x_overlap(low, high) or abs(low["x"] - high["x"]) <= 8 for low in lower for high in upper)


def _fraction_from_lines(upper: list[dict], lower: list[dict]) -> str:
    if _math_only(upper) and _math_only(lower):
        return f"{_join_math_line(upper)}/{_join_math_line(lower)}"
    numer = [item for item in upper if any(_x_overlap(item, low) or abs(item["x"] - low["x"]) <= 6 for low in lower) and _fraction_token(item["text"])]
    if not numer:
        return " ".join(part for part in (_join_math_line(upper), _join_math_line(lower)) if part)
    fraction = f"{_join_math_line(numer)}/{_join_math_line(lower)}"
    rest = [item for item in upper if item not in numer]
    joined = _join_math_line(rest)
    if not joined:
        return fraction
    # Put the fraction back where the numerator sat.
    anchor = min(item["x"] for item in numer)
    before = _join_math_line([item for item in rest if item["x"] < anchor])
    after = _join_math_line([item for item in rest if item["x"] >= anchor])
    return " ".join(part for part in (before, fraction, after) if part)


def collect_answer_key(text: str, question_count: int) -> dict[int, str]:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    # Walk from the end and keep the dense trailing run of n+letter pairs.
    tail: list[tuple[int, str]] = []
    seen_pair = False
    for line in reversed(lines):
        if re.fullmatch(r"answer\s*key", line, flags=re.I):
            if seen_pair:
                continue
            continue
        match = LINE_PAIR_RE.match(line)
        if match:
            tail.append((int(match.group(1)), match.group(2).upper()))
            seen_pair = True
            continue
        grid = PAIR_RE.findall(line)
        if grid and len(grid) >= 2 and all(letter.upper() in LETTERS for _, letter in grid):
            for number, letter in reversed(grid):
                tail.append((int(number), letter.upper()))
            seen_pair = True
            continue
        if seen_pair:
            break
    tail.reverse()
    found: dict[int, str] = {}
    limit = question_count if question_count > 0 else 200
    for number, letter in tail:
        if 1 <= number <= limit and letter in LETTERS:
            found[number] = letter
    if question_count and len(found) >= max(4, int(question_count * 0.8)):
        return found

    # Grid or unlabeled key: take the densest run of pairs after the last question.
    pairs = [(int(number), letter.upper()) for number, letter in PAIR_RE.findall(text)]
    dense: dict[int, str] = {}
    for number, letter in pairs:
        if 1 <= number <= limit and letter in LETTERS:
            dense[number] = letter
    if question_count and len(dense) >= max(4, int(question_count * 0.8)):
        # Drop stray pairs whose numbers sit far above the question count.
        return {n: dense[n] for n in range(1, question_count + 1) if n in dense}
    return found or dense


def header_info(text: str) -> dict:
    subject = ""
    match = SUBJECT_RE.search(text)
    if match:
        subject = sanitize_text(match.group(1))
    return {
        "adnan": bool(HEADER_RE.search(text)),
        "subject": subject,
        "biology": bool(re.search(r"9\s*\(\s*Biology\s*\)", text, flags=re.I)),
    }


def looks_like_adnan(pdf: Path) -> bool:
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    if not HEADER_RE.search(text):
        return False
    letters = len(re.findall(r"(?m)^\s*[A-D]\s*$", text))
    glued = len(re.findall(r"[A-D][\u0600-\u06FF]", text))
    return letters >= 8 or glued >= 4 or "Answer Key" in text or bool(re.search(r"(?m)^\d{1,3}\s+[A-D]\s*$", text))


def urdu_runs_for_page(doc: pymupdf.Document, page: pymupdf.Page, maps: dict) -> tuple[list[dict], float]:
    runs = BIO.extract_runs(doc, page, maps)
    urdu = [run for run in runs if run["urdu"]]
    latin_nums = [
        run
        for run in runs
        if (not run["urdu"]) and re.fullmatch(r"\d{1,3}", run["text"].strip()) and (run["x"] < 40 or run["x"] > 740)
    ]
    dict_nums = []
    data = page.get_text("dict")
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = (span.get("text") or "").strip()
                bbox = span.get("bbox") or [0, 0, 0, 0]
                font = str(span.get("font") or "")
                if re.fullmatch(r"\d{1,3}", text) and "Bold" in font and "Calibri" not in font and (bbox[0] < 36 or bbox[0] > 530):
                    dict_nums.append((int(text), float(bbox[1])))
    offsets = []
    for run in latin_nums:
        number = int(run["text"].strip())
        match = next((item for item in dict_nums if item[0] == number), None)
        if match:
            delta = run["y"] - match[1]
            if 50 <= delta <= 80:
                offsets.append(delta)
    offset = sorted(offsets)[len(offsets) // 2] if offsets else 67.0
    # Urdu content-stream y drifts relative to dict y. Fit a line from the
    # first and last Nastaleeq lines on the page.
    dict_urdu_ys = []
    data_urdu = page.get_text("dict")
    for block in data_urdu.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                font = str(span.get("font") or "")
                bbox = span.get("bbox") or [0, 0, 0, 0]
                if "Nastaleeq" in font and float(bbox[1]) > 145:
                    dict_urdu_ys.append(float(bbox[1]))
    content_ys = [run["y"] for run in urdu if run["y"] > 180]
    slope = 1.0
    intercept = -offset
    if len(dict_urdu_ys) >= 2 and len(content_ys) >= 2:
        c0, c1 = min(content_ys), max(content_ys)
        d0, d1 = min(dict_urdu_ys), max(dict_urdu_ys)
        if c1 - c0 > 20:
            slope = (d1 - d0) / (c1 - c0)
            intercept = d0 - slope * c0
    # Content-stream x is about 4/3 of the dict x on these Chrome papers.
    dict_rights = []
    data = page.get_text("dict")
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = (span.get("text") or "").strip()
                bbox = span.get("bbox") or [0, 0, 0, 0]
                font = str(span.get("font") or "")
                if re.fullmatch(r"\d{1,3}", text) and "Bold" in font and "Calibri" not in font and bbox[0] > 530:
                    dict_rights.append(float(bbox[0]))
    content_rights = [run["x"] for run in latin_nums if run["x"] > 700]
    scale = 1.0
    if dict_rights and content_rights:
        scale = (sum(content_rights) / len(content_rights)) / (sum(dict_rights) / len(dict_rights))
    if not (1.15 <= scale <= 1.5):
        scale = 4 / 3
    mapped = []
    for run in urdu:
        mapped.append({**run, "x": run["x"] / scale, "y": slope * run["y"] + intercept})
    # Content-stream y can drift by several points. Snap each run to the
    # nearest Nastaleeq line from the page dict, which shares the English y.
    dict_lines = sorted(set(round(y, 1) for y in dict_urdu_ys))
    if dict_lines:
        snapped = []
        for run in mapped:
            nearest = min(dict_lines, key=lambda y: abs(y - run["y"]))
            if abs(nearest - run["y"]) <= 14:
                run = {**run, "y": nearest}
            snapped.append(run)
        mapped = snapped
    return mapped, offset


URDU_HEADER_RE = re.compile(r"انتخاب\s*کریں|سوال\s*نمبر|درست\s*جواب|^ست$")


def question_number_anchors(spans: list[dict], page_height: float) -> tuple[dict[int, dict], dict[int, dict]]:
    left: dict[int, dict] = {}
    right: dict[int, dict] = {}
    for span in spans:
        if span["y"] > page_height - 18 or not is_bold_number(span):
            continue
        number = int(span["text"].strip())
        if number < 1 or number > 200:
            continue
        target = left if span["x"] < 36 else right
        current = target.get(number)
        if current is None or abs(span["y"] - current["y"]) > 0:
            if current is None or span["x"] < current["x"]:
                target[number] = {"n": number, "x": span["x"], "y": span["y"]}
    return left, right


def dict_urdu_spans(page: pymupdf.Page) -> list[dict]:
    found = []
    data = page.get_text("dict")
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                font = str(span.get("font") or "")
                text = span.get("text") or ""
                if "Nastaleeq" in font or "Jameel" in font or is_arabic(text):
                    bbox = span.get("bbox") or [0, 0, 0, 0]
                    found.append({"text": text, "y": float(bbox[1])})
    return found


def urdu_letter_set(text: str) -> set[str]:
    normalized = unicodedata.normalize("NFKC", text or "")
    return {ch for ch in normalized if "\u0600" <= ch <= "\u06FF"}


def urdu_matches_dict(spans: list[dict], stem: str, y0: float, y1: float, prev_y: float | None) -> bool:
    letters = urdu_letter_set(stem)
    if len(letters) < 4:
        return True
    band = "".join(span["text"] for span in spans if y0 - 16 <= span["y"] < y1 - 6)
    band_letters = urdu_letter_set(band)
    if not band_letters:
        return False
    own = len(letters & band_letters) / len(letters)
    if own < 0.72:
        return False
    if prev_y is not None:
        prev = "".join(span["text"] for span in spans if prev_y - 16 <= span["y"] < y0 - 8)
        prev_letters = urdu_letter_set(prev)
        if prev_letters and len(letters & prev_letters) / len(letters) > own:
            return False
    return True


def answer_key_y(spans: list[dict]) -> float | None:
    hits = [span["y"] for span in spans if re.search(r"answer\s*key", span["text"], flags=re.I)]
    return min(hits) if hits else None


def _wide_urdu_line(runs: list[dict], y0: float, y1: float) -> float | None:
    lines: dict[int, list[dict]] = {}
    for run in runs:
        if y0 <= run["y"] < y1 and run["x"] >= 40:
            lines.setdefault(round(run["y"]), []).append(run)
    wide = []
    for y, items in lines.items():
        xs = [item["x"] for item in items]
        if max(xs) - min(xs) >= 300:
            wide.append(float(y))
    return min(wide) if wide else None


def content_question_starts(runs: list[dict]) -> list[dict]:
    # The number font differs by paper. Accept a font only when the same
    # number is painted on both the left and the right at the same y.
    digits = [
        run
        for run in runs
        if not run.get("urdu")
        and re.fullmatch(r"\d", run["text"].strip())
        and (run["x"] < 46 or run["x"] > 700)
    ]
    starts = []
    for side_x, other_min in ((46, 700),):
        pass
    paired_fonts = set()
    for left_run in digits:
        if left_run["x"] >= 46:
            continue
        if any(
            right_run["x"] > 700
            and right_run["font"] == left_run["font"]
            and right_run["text"].strip() == left_run["text"].strip()
            and abs(right_run["y"] - left_run["y"]) <= 4
            for right_run in digits
        ):
            paired_fonts.add(left_run["font"])
    digits = [run for run in digits if run["font"] in paired_fonts]
    left = [run for run in digits if run["x"] < 46]
    right = [run for run in digits if run["x"] > 700]
    def groups(items: list[dict]) -> list[tuple[int, float]]:
        items = sorted(items, key=lambda run: (run["y"], run["x"]))
        found = []
        index = 0
        while index < len(items):
            group = [items[index]]
            cursor = index + 1
            while cursor < len(items) and abs(items[cursor]["y"] - group[0]["y"]) < 2 and items[cursor]["x"] - group[-1]["x"] < 16:
                group.append(items[cursor])
                cursor += 1
            label = "".join(run["text"].strip() for run in group)
            if label.isdigit():
                found.append((int(label), group[0]["y"]))
            index = cursor
        return found
    right_map = {}
    for number, y in groups(right):
        right_map.setdefault(number, y)
    for number, y in groups(left):
        other = right_map.get(number)
        if other is not None and abs(other - y) <= 4:
            starts.append({"n": number, "y": y})
    starts.sort(key=lambda item: item["y"])
    return starts


def pair_urdu_from_content(runs: list[dict], start: dict, next_y: float | None) -> dict:
    """Pair Urdu in the PDF content-stream coordinates, the same band Biology uses."""
    urdu_runs = [run for run in runs if run.get("urdu")]
    latin_runs = [run for run in runs if not run.get("urdu")]
    y0 = start["y"] - 4
    y1 = (next_y - 2) if next_y is not None else start["y"] + 78
    band_latin = [run for run in latin_runs if y0 <= run["y"] < y1]
    letter_runs = [
        run
        for run in band_latin
        if run["text"].strip() in OPTION_SET and run["x"] < 700 and run["y"] > start["y"] + 6
    ]
    if len(letter_runs) < 4:
        return {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
    letter_y = min(run["y"] for run in letter_runs)
    bounds = BIO.column_bounds(letter_runs)
    option_top = letter_y
    stem_runs = [
        run
        for run in urdu_runs
        if start["y"] - 3.5 <= run["y"] < option_top - 1 and run["x"] > 280
    ]
    stem = sanitize_text(BIO.join_urdu_lines(stem_runs))
    stem = URDU_HEADER_RE.sub("", stem).strip()
    options = ["", "", "", ""]
    option_bottom = min((next_y + 12) if next_y is not None else letter_y + 38, letter_y + 38)
    for index, col in enumerate(bounds):
        chosen = [
            run
            for run in urdu_runs
            if letter_y + 1 <= run["y"] <= option_bottom
            and BIO.in_column(run, col)
            and not (next_y is not None and run["x"] > 390 and run["y"] >= next_y - 2)
        ]
        text = sanitize_text(BIO.join_urdu_option(chosen)) if chosen else ""
        # A single leftover glyph is not an option.
        options[index] = "" if len(urdu_letter_set(text)) < 2 and not re.search(r"[A-Za-z0-9]", text) else text
    if not stem:
        return {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
    # Keep a paired stem even when the Urdu option line is missing or partial.
    if any(options) and (any(not value for value in options) or len(set(options)) < 4):
        options = ["", "", "", ""]
    return {"status": "ok", "stem": stem, "options": options}


def pair_urdu_row(
    runs: list[dict],
    left: dict,
    right: dict | None,
    letter_y: float,
    prev_letter_y: float | None,
    next_letter_y: float | None,
    next_number_y: float | None,
    bounds: list[tuple[float, float]],
    letters: list[dict],
) -> dict:
    # The right-hand number must be the same question and sit on the same row.
    if right is None or abs(right["y"] - left["y"]) > 4:
        return {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
    prev_option_y = _wide_urdu_line(runs, (prev_letter_y or 0) + 10, letter_y - 4) if prev_letter_y else None
    # Urdu stems can sit a few points above the question number.
    stem_top = left["y"] - 14
    if prev_option_y is not None:
        stem_top = max(stem_top, prev_option_y + 4)
    # Urdu options sit about 12–30 pt below the English option letters.
    option_limit = min((next_letter_y - 4) if next_letter_y else letter_y + 34, letter_y + 34)
    option_line_y = _wide_urdu_line(runs, letter_y + 10, option_limit)
    stem_bottom = left["y"] + 24
    if next_number_y is not None:
        stem_bottom = min(stem_bottom, next_number_y - 10)
    if option_line_y is not None:
        stem_bottom = min(stem_bottom, option_line_y - 2)
    stem_runs = [
        run
        for run in runs
        if stem_top <= run["y"] < stem_bottom and run["x"] >= 160 and run.get("text", "").strip() not in {"ست", "در", "جواب", "کا", "انتخاب", "کریں۔", "کریں"}
    ]
    stem = sanitize_text(BIO.join_urdu(stem_runs)) if stem_runs else ""
    stem = URDU_HEADER_RE.sub("", stem).strip()
    stem = re.sub(r"در\s*جواب\s*۔?", "", stem).strip()
    options = ["", "", "", ""]
    if len(letters) == 4 and len(bounds) == 4 and option_line_y is not None:
        for index, (x0, x1) in enumerate(bounds):
            chosen = [
                run
                for run in runs
                if abs(run["y"] - option_line_y) <= 3 and x0 - 10 <= run["x"] < x1 + 4
            ]
            options[index] = sanitize_text(BIO.join_urdu(chosen)) if chosen else ""
    if not stem:
        return {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
    if any(options) and any(not value for value in options):
        return {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
    return {"status": "ok", "stem": stem, "options": options}


def urdu_in_band(runs: list[dict], y0: float, y1: float, x0: float, x1: float) -> str:
    chosen = [run for run in runs if y0 <= run["y"] < y1 and x0 <= run["x"] < x1]
    if not chosen:
        return ""
    return sanitize_text(BIO.join_urdu(chosen))


def _math_token(text: str) -> bool:
    token = text.strip()
    if not token:
        return False
    return bool(re.fullmatch(r"[0-9A-Za-z+\-−×÷=().,/√°∠Δπθαβγ]+", token.replace(" ", "")))


def _embedded_math(text: str) -> str:
    parts = re.findall(r"[0-9A-Za-z]+(?:\.[0-9]+)?|[+\-−×÷=()√°∠Δ]", text)
    return "".join(parts)


def rebuild_urdu_math(spans: list[dict], y0: float, y1: float) -> str:
    """Rebuild the Urdu-side math cluster in logical order from dict spans."""
    chosen = []
    for span in spans:
        if not (y0 <= span["y"] < y1 and span["x"] > 340):
            continue
        if is_bold_number(span) or span["text"].strip() in OPTION_SET:
            continue
        math = span["text"].strip() if _math_token(span["text"]) else _embedded_math(span["text"])
        if not math or not re.search(r"[0-9A-Za-z+\-−×=]", math):
            continue
        chosen.append({**span, "text": math})
    if not chosen:
        return ""
    # Math inside an Urdu line stays left-to-right.
    chosen.sort(key=lambda span: span["x"])
    baseline = sorted(span["y"] for span in chosen if span["size"] >= 9)
    base_y = baseline[len(baseline) // 2] if baseline else chosen[0]["y"]
    tokens = []
    for span in chosen:
        text = span["text"].strip().replace("−", "-")
        superscript = span["size"] <= 9.0 and span["y"] <= base_y - 0.6 and re.fullmatch(r"[0-9+\-]+", text)
        if superscript and tokens:
            tokens[-1] += text.translate(SUPER)
            continue
        tokens.append(text.replace("-", "−"))
    forward = " ".join(token for token in tokens if token)
    backward = " ".join(token for token in reversed(tokens) if token)
    return sanitize_text(forward), sanitize_text(backward)


def math_signature(text: str) -> str:
    mapped = (text or "").translate(str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻", "0123456789-"))
    mapped = mapped.replace("−", "-").replace("–", "-")
    return "".join(ch for ch in mapped if ch.isdigit() or ch in "-+×x/^")


def choose_urdu_math(stem_en: str, rebuilt) -> str:
    if not rebuilt:
        return ""
    if isinstance(rebuilt, str):
        return rebuilt
    forward, backward = rebuilt
    target = math_signature(stem_en)
    if target and math_signature(forward) == target:
        return forward
    if target and math_signature(backward) == target:
        return backward
    return forward


def restore_urdu_math(stem: str, math: str) -> str:
    """Put superscripts and minus signs back when the Urdu join flattened them."""
    if not stem or not math:
        return stem
    digit_map = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")
    stem_digits = re.findall(r"\d", stem.translate(digit_map))
    math_digits = re.findall(r"\d", math.translate(digit_map))
    if not math_digits or stem_digits != math_digits:
        # Still restore a missing minus or superscript when the digits match as a multiset.
        if sorted(stem_digits) != sorted(math_digits):
            return stem
    # Replace a flattened digit run with the math cluster when the cluster carries signs or scripts.
    if not re.search(r"[⁻−\-×^²³]", math) and not re.search(r"[a-zA-Z]", math):
        return stem
    # If the stem already contains the math cluster, keep it.
    compact_stem = re.sub(r"\s+", "", stem)
    compact_math = re.sub(r"\s+", "", math)
    if compact_math and compact_math in compact_stem:
        return stem
    # Swap the flattened digit sequence for the rebuilt math, preserving surrounding Urdu.
    # Replace the flattened math run inside the Urdu stem with the rebuilt cluster.
    pattern = r"[^\u0600-\u06FF]*".join(re.escape(digit) for digit in math_digits)
    if not pattern:
        return stem
    match = re.search(pattern, stem)
    if not match:
        return stem
    start, end = match.span()
    while start > 0 and stem[start - 1] in "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.+-−×÷=()[] ":
        start -= 1
    while end < len(stem) and stem[end] in "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.+-−×÷=()[]²³ ":
        end += 1
    return sanitize_text(stem[:start] + math + stem[end:])


def extract_layout_pdf(pdf: Path) -> dict:
    doc = pymupdf.open(pdf)
    full_text = "\n".join(page.get_text() for page in doc)
    maps = BIO.font_maps(doc)
    anchors: list[dict] = []
    pages_spans: list[list[dict]] = []
    pages_urdu: list[list[dict]] = []
    page_rights: list[dict[int, dict]] = []
    page_dict_urdu: list[list[dict]] = []
    page_runs: list[list[dict]] = []
    page_starts: list[list[dict]] = []
    for page_index, page in enumerate(doc):
        spans = page_spans(page)
        pages_spans.append(spans)
        pages_urdu.append(urdu_runs_for_page(doc, page, maps)[0])
        page_dict_urdu.append(dict_urdu_spans(page))
        runs = BIO.extract_runs(doc, page, maps)
        page_runs.append(runs)
        page_starts.append(content_question_starts(runs))
        left_map, right_map = question_number_anchors(spans, page.rect.height)
        page_rights.append(right_map)
        for anchor in left_map.values():
            anchors.append({**anchor, "page": page_index})

    # Keep the first occurrence of each number in reading order.
    ordered: list[dict] = []
    seen = set()
    for anchor in sorted(anchors, key=lambda item: (item["page"], item["y"], item["x"])):
        if anchor["n"] in seen:
            continue
        seen.add(anchor["n"])
        ordered.append(anchor)
    ordered.sort(key=lambda item: item["n"])

    key = collect_answer_key(full_text, len(ordered) or 0)
    questions = []
    problems = []
    for index, anchor in enumerate(ordered):
        page_index = anchor["page"]
        spans = pages_spans[page_index]
        urdu = pages_urdu[page_index]
        right_anchors = page_rights[page_index]
        y0 = anchor["y"] - 3
        next_same = next((item for item in ordered[index + 1 :] if item["page"] == page_index), None)
        y1 = (next_same["y"] - 2) if next_same else (anchor["y"] + 78)
        key_y = answer_key_y(spans)
        if key_y is not None:
            y1 = min(y1, key_y - 2)
        letters = option_letters(spans, y0, y1)
        rtl = False
        if len(letters) == 4:
            xs = [span["x"] for span in letters]
            rtl = xs[0] > xs[-1] or (letters[0]["text"].strip() == "A" and letters[0]["x"] > 400)
            # Confirm RTL when A sits to the right of D.
            by_letter = {span["text"].strip(): span["x"] for span in letters}
            if all(letter in by_letter for letter in LETTERS):
                rtl = by_letter["A"] > by_letter["D"]
        letter_y = min((span["y"] for span in letters), default=anchor["y"] + 16)
        # The stem ends where the option row begins. Wrapped option text sits
        # above the A marker, so the cut is the option row's y-band, not the letter baseline.
        stem_cut = option_band_top(spans, letters, y0, y1)
        bounds = column_bounds(letters, rtl) if letters else column_bounds([], rtl)

        stem_spans = [
            span
            for span in spans
            if y0 <= span["y"] < stem_cut
            and 20 < span["x"] < ENGLISH_RIGHT
            and span["text"].strip() not in OPTION_SET
            and not is_bold_number(span)
        ]
        stem_en = join_latin_math(stem_spans)
        stem_en = re.sub(rf"^{anchor['n']}\s*", "", stem_en).strip()
        right_anchor = right_anchors.get(anchor["n"])
        page_has_urdu = any(is_arabic(run.get("text", "")) for run in urdu)
        urdu_pairing = "absent"
        stem_ur = ""
        paired_options_ur = ["", "", "", ""]
        if page_has_urdu:
            starts = page_starts[page_index]
            start = next((item for item in starts if item["n"] == anchor["n"]), None)
            next_start = None
            if start is not None:
                later = [item for item in starts if item["y"] > start["y"] + 2]
                next_start = min(later, key=lambda item: item["y"]) if later else None
            if start is None or right_anchor is None or abs(right_anchor["y"] - anchor["y"]) > 4:
                paired = {"status": "unpaired", "stem": "", "options": ["", "", "", ""]}
            else:
                paired = pair_urdu_from_content(page_runs[page_index], start, next_start["y"] if next_start else None)
                # Options can continue on the next page before that page's first question.
                if paired["status"] != "ok" and page_index + 1 < len(page_runs) and not any(paired["options"]):
                    follow = page_runs[page_index + 1]
                    follow_starts = page_starts[page_index + 1]
                    follow_limit = follow_starts[0]["y"] - 2 if follow_starts else 180
                    carried = [run for run in follow if run["y"] < follow_limit]
                    if start is not None and carried:
                        paired = pair_urdu_from_content([*page_runs[page_index], *carried], start, follow_limit)
            urdu_pairing = paired["status"]
            stem_ur = paired["stem"]
            paired_options_ur = paired["options"]
            if stem_ur:
                math = choose_urdu_math(stem_en, rebuild_urdu_math(spans, anchor["y"] - 4, stem_cut))
                stem_ur = restore_urdu_math(stem_ur, math)

        options_en = ["", "", "", ""]
        options_ur = paired_options_ur
        option_bottom = y1
        for option_index, (x0, x1) in enumerate(bounds):
            option_spans = [
                span
                for span in spans
                if stem_cut <= span["y"] < option_bottom
                and x0 <= span["x"] < x1
                and span["x"] < 600
                and span["text"].strip() not in OPTION_SET
                and not is_bold_number(span)
                and "Nastaleeq" not in span["font"]
                and "Jameel" not in span["font"]
            ]
            options_en[option_index] = join_latin_math(option_spans)

        # English-only papers have no Urdu. Drop copied Latin from the Urdu slots.
        if urdu_pairing != "ok" and not any(is_arabic(value) for value in [stem_ur, *options_ur]):
            stem_ur = ""
            options_ur = ["", "", "", ""]
        # A partial Urdu option set is usually a leaked stem. Drop the Urdu side.
        if any(options_ur) and (any(not value for value in options_ur) or len(set(options_ur)) < 4):
            stem_ur = ""
            options_ur = ["", "", "", ""]
            urdu_pairing = "unpaired"
        if urdu_pairing == "unpaired":
            stem_ur = ""
            options_ur = ["", "", "", ""]
        # Urdu-only papers: keep Latin formulas that appear as the option text.
        if not stem_en and stem_ur:
            options_en = ["", "", "", ""]
        elif stem_en and not any(options_en) and any(options_ur) and all(
            (not value) or (not is_arabic(value) and bool(re.search(r"[A-Za-z0-9]", value))) for value in options_ur
        ):
            options_en = options_ur[:]
            options_ur = ["", "", "", ""]

        answer = key.get(anchor["n"], "")
        item = {
            "number": anchor["n"],
            "stemEn": stem_en,
            "stemUr": stem_ur,
            "optionsEn": options_en,
            "optionsUr": options_ur,
            "answer": answer,
            "page": page_index + 1,
            "urduPairing": urdu_pairing,
        }
        if urdu_pairing == "unpaired":
            problems.append(f"q{anchor['n']}: Urdu text could not be paired with this question number")
        if not stem_en and not stem_ur:
            problems.append(f"q{anchor['n']}: no stem matched a clean pattern")
        if stem_en and any(not value for value in options_en):
            problems.append(f"q{anchor['n']}: English options A–D were incomplete")
        if stem_ur and not stem_en and any(not value for value in options_ur):
            problems.append(f"q{anchor['n']}: Urdu options A–D were incomplete")
        if not stem_en and not any(options_ur) and any(not value for value in options_en):
            problems.append(f"q{anchor['n']}: options A–D were incomplete")
        if answer not in OPTION_SET:
            problems.append(f"q{anchor['n']}: answer key was missing or ambiguous")
        questions.append(item)

    return sanitize_obj(
        {
            "engine": "adnan-layout",
            "pageCount": doc.page_count,
            "questions": questions,
            "problems": problems,
            "header": header_info(full_text),
            "headerText": "\n".join(full_text.splitlines()[:40]),
        }
    )
