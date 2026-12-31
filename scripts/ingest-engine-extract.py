#!/usr/bin/env python3
"""Deterministic ingest engine dispatcher.

Reuses the reviewed per-subject extractors. Adds header detection, per-question
bounding boxes, glyph flags for symbol-loss gates, and PNG crops. No OCR and
no model calls.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
from pathlib import Path

import pymupdf


def _utf8_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            reconfigure(encoding="utf-8")


_utf8_stdio()

ROOT = Path(__file__).resolve().parents[1]
SCRIPTS = Path(__file__).resolve().parent
LETTERS = "ABCD"
SUPER = set("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾")
SUB = set("₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")

PROFILES = {
    "biology-table": "extract-biology-mcqs.py",
    "maths": "extract-mathematics-mcqs.py",
    "physics": "extract-physics-mcqs.py",
    "chemistry": "extract-chemistry-mcqs.py",
    "chemistry-tech-urdu": "extract-chemistry-tech-mcqs.py",
    "general-science": "extract-general-science-mcqs.py",
    "english-split-number": "extract-english-mcqs.py",
    "urdu-only-rtl": "extract-chemistry-tech-mcqs.py",
    "computer-science": "extract-computer-science-mcqs.py",
}

HEADER_PROFILES = [
    ("chemistry-tech-urdu", re.compile(r"chemistry[\s-]*tech|کیمسٹری\s*ٹیک|کیمسٹری ٹیک", re.I)),
    ("general-science", re.compile(r"general\s*science|جنرل\s*سائنس|عمومی\s*سائنس", re.I)),
    ("computer-science", re.compile(r"computer|کمپیوٹر", re.I)),
    ("english-split-number", re.compile(r"english|انگریزی", re.I)),
    ("maths", re.compile(r"math|ریاضی", re.I)),
    ("chemistry", re.compile(r"chemistry|کیمیا", re.I)),
    ("physics", re.compile(r"physics|طبیعیات|فزکس", re.I)),
    ("biology-table", re.compile(r"biology|حیاتیات|بائیولوجی", re.I)),
]


def _load(filename: str):
    path = SCRIPTS / filename
    spec = importlib.util.spec_from_file_location(path.stem.replace("-", "_"), path)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def emit_progress(payload: dict) -> None:
    sys.stderr.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stderr.flush()


def dump(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.write("\n")


def page_text(doc: pymupdf.Document, limit: int = 3) -> str:
    parts = []
    for index, page in enumerate(doc):
        if index >= limit:
            break
        parts.append(page.get_text() or "")
    return "\n".join(parts)


def detect_profile(header: str, filename: str) -> str | None:
    labeled = re.search(r"9\s*\(([^)]+)\)", header)
    scope = f"{labeled.group(1) if labeled else ''} {header[:1200]} {filename}"
    for profile, pattern in HEADER_PROFILES:
        if pattern.search(scope):
            return profile
    urdu = len(re.findall(r"[\u0600-\u06FF]", header))
    latin = len(re.findall(r"[A-Za-z]", header))
    if urdu >= 40 and latin < 20:
        return "urdu-only-rtl"
    return None


def fingerprint(header: str) -> dict:
    urdu = len(re.findall(r"[\u0600-\u06FF]", header))
    latin = len(re.findall(r"[A-Za-z]", header))
    return {
        "urduChars": urdu,
        "latinChars": latin,
        "bilingual": urdu >= 20 and latin >= 20,
        "urduOnly": urdu >= 40 and latin < 20,
        "englishOnly": latin >= 40 and urdu < 8,
        "adnanHeader": bool(re.search(r"ADNAN\s+SHEERAZ", header, re.I)),
    }


def text_layer_chars(doc: pymupdf.Document) -> int:
    total = 0
    for page in doc:
        total += len("".join((page.get_text() or "").split()))
    return total


def detect_meta(pdf: Path) -> dict:
    doc = pymupdf.open(pdf)
    header = page_text(doc, 2)
    profile = detect_profile(header, pdf.name)
    chapter = None
    match = re.search(r"(?:^|[_\-\s.])(?:ch(?:apter)?|unit)?[_\-\s.]*0*(\d{1,2})$", pdf.stem, re.I)
    if match:
        chapter = int(match.group(1))
    class_match = re.search(r"\b([9]|10|11|12)\s*\(", header)
    text_chars = text_layer_chars(doc)
    page_count = max(doc.page_count, 1)
    return {
        "pageCount": doc.page_count,
        "headerText": "\n".join(header.splitlines()[:40]),
        "profile": profile,
        "chapterNumber": chapter,
        "classLabel": class_match.group(1) if class_match else None,
        "board": "PTB" if re.search(r"PTB|Punjab|ADNAN\s+SHEERAZ", header, re.I) else None,
        "fingerprint": fingerprint(header),
        "textChars": text_chars,
        "scanned": text_chars < 20 * page_count,
    }


def biology_extract(pdf: Path) -> dict:
    bio = _load("extract-biology-mcqs.py")
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    expected = bio.expected_from_key(pdf)
    if expected < 4:
        expected = 100
    chapter = bio.extract_chapter(0, pdf=pdf, expected=expected)
    questions = []
    for item in chapter["questions"]:
        questions.append(
            {
                **item,
                "valid": True,
                "reasons": [],
            }
        )
    return {
        "engine": "biology-table",
        "pageCount": doc.page_count,
        "expected": expected,
        "questions": questions,
        "problems": chapter.get("problems") or [],
        "headerText": "\n".join(text.splitlines()[:40]),
    }


def run_profile(profile: str, pdf: Path) -> dict:
    if profile == "biology-table":
        return biology_extract(pdf)
    filename = PROFILES.get(profile)
    if not filename:
        raise SystemExit(f"Unknown profile {profile}")
    module = _load(filename)
    extracted = module.extract_pdf(pdf)
    doc = pymupdf.open(pdf)
    header = page_text(doc, 2)
    extracted.setdefault("engine", profile)
    extracted.setdefault("pageCount", doc.page_count)
    extracted.setdefault("headerText", "\n".join(header.splitlines()[:40]))
    extracted.setdefault("problems", [])
    extracted.setdefault("expected", len(extracted.get("questions") or []))
    return extracted


def normalize_question(item: dict) -> dict:
    options_en = list(item.get("optionsEn") or ["", "", "", ""])
    options_ur = list(item.get("optionsUr") or ["", "", "", ""])
    while len(options_en) < 4:
        options_en.append("")
    while len(options_ur) < 4:
        options_ur.append("")
    reasons = [str(reason) for reason in (item.get("reasons") or [])]
    valid = bool(item.get("valid", not reasons))
    return {
        "number": int(item.get("number") or 0),
        "stemEn": item.get("stemEn") or "",
        "stemUr": item.get("stemUr") or "",
        "optionsEn": [str(opt or "") for opt in options_en[:4]],
        "optionsUr": [str(opt or "") for opt in options_ur[:4]],
        "answer": str(item.get("answer") or "").strip().upper()[:1],
        "page": item.get("page"),
        "valid": valid,
        "reasons": reasons,
    }


def page_spans(page: pymupdf.Page) -> list[dict]:
    spans = []
    data = page.get_text("dict")
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = (span.get("text") or "").strip()
                if not text:
                    continue
                bbox = span["bbox"]
                flags = int(span.get("flags") or 0)
                size = float(span.get("size") or 0)
                spans.append(
                    {
                        "text": text,
                        "x": bbox[0],
                        "y": bbox[1],
                        "x1": bbox[2],
                        "y1": bbox[3],
                        "font": span.get("font") or "",
                        "size": size,
                        "flags": flags,
                        "superscript": bool(flags & 1) or any(ch in SUPER for ch in text),
                        "subscript": any(ch in SUB for ch in text),
                    }
                )
    return spans


def question_anchors(spans: list[dict], page: pymupdf.Page) -> list[tuple[int, float, float]]:
    anchors = []
    width = page.rect.width
    for span in spans:
        if not re.fullmatch(r"\d{1,3}", span["text"]):
            continue
        number = int(span["text"])
        if not (1 <= number <= 200):
            continue
        bold = "Bold" in span["font"] or "bold" in span["font"]
        left = span["x"] < 48
        right = span["x1"] > width - 48
        if bold or left or right:
            anchors.append((number, span["y"], span["y1"]))
    anchors.sort(key=lambda item: item[1])
    # Keep the first visual anchor for each number on this page.
    seen = set()
    unique = []
    for item in anchors:
        if item[0] in seen:
            continue
        seen.add(item[0])
        unique.append(item)
    unique.sort(key=lambda item: item[1])
    return unique


def glyph_flags(spans: list[dict]) -> dict:
    blob = " ".join(span["text"] for span in spans)
    return {
        "superscript": any(span["superscript"] for span in spans) or any(ch in SUPER for ch in blob),
        "subscript": any(span["subscript"] for span in spans) or any(ch in SUB for ch in blob),
        "times": "×" in blob or "·" in blob,
        "sqrt": "√" in blob,
        "logBase": bool(re.search(r"\blog\b", blob, re.I)),
        "logBaseMissing": False,
    }


def attach_boxes(pdf: Path, questions: list[dict], progress: bool) -> list[dict]:
    doc = pymupdf.open(pdf)
    page_count = doc.page_count
    by_page: dict[int, list[dict]] = {index: [] for index in range(page_count)}
    for question in questions:
        page = question.get("page")
        if isinstance(page, int) and 1 <= page <= page_count:
            by_page[page - 1].append(question)
        else:
            by_page[0].append(question)

    for page_index, page in enumerate(doc):
        if progress:
            emit_progress(
                {
                    "type": "progress",
                    "stage": "bbox",
                    "page": page_index + 1,
                    "pageCount": page_count,
                }
            )
        spans = page_spans(page)
        anchors = question_anchors(spans, page)
        key_ys = [span["y"] for span in spans if re.search(r"answer\s*key", span["text"], re.I)]
        cutoff = min(key_ys) if key_ys else page.rect.height
        anchor_map = {number: (y, y1) for number, y, y1 in anchors}
        ordered = [number for number, _y, _y1 in anchors]
        for question in questions:
            number = question["number"]
            page_no = question.get("page")
            if isinstance(page_no, int) and page_no != page_index + 1:
                continue
            if number not in anchor_map and not isinstance(page_no, int):
                continue
            if number in anchor_map:
                y, y1 = anchor_map[number]
                next_ys = [anchor_map[n][0] for n in ordered if anchor_map[n][0] > y + 2]
                top = max(0, y - 3)
                bottom = (min(next_ys) - 3) if next_ys else cutoff
                if bottom <= top + 12:
                    bottom = min(page.rect.height, y1 + 10)
                question["page"] = page_index + 1
                question["bbox"] = [
                    8.0,
                    round(top, 2),
                    round(page.rect.width - 8.0, 2),
                    round(min(page.rect.height, bottom), 2),
                ]
                region = [
                    span
                    for span in spans
                    if question["bbox"][1] <= span["y"] < question["bbox"][3]
                ]
                question["glyphs"] = glyph_flags(region)
            elif question.get("page") == page_index + 1 and "bbox" not in question:
                question["bbox"] = [8.0, 36.0, round(page.rect.width - 8.0, 2), round(page.rect.height - 36.0, 2)]
                question["glyphs"] = glyph_flags(spans)
    for question in questions:
        question.setdefault("bbox", None)
        question.setdefault("glyphs", {
            "superscript": False,
            "subscript": False,
            "times": False,
            "sqrt": False,
            "logBase": False,
            "logBaseMissing": False,
        })
        if not question.get("page"):
            question["page"] = 1
    return questions


LETTER_SUB = {"a": "ₐ", "e": "ₑ", "x": "ₓ", "i": "ᵢ", "o": "ₒ"}
DIGIT_SUB = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")


def log_base_represented(blob: str, token: str) -> bool:
    if token.translate(DIGIT_SUB) in blob:
        return True
    letter = LETTER_SUB.get(token)
    if letter and letter in blob:
        return True
    if f"_{token}" in blob or f"log_{token}" in blob.lower():
        return True
    return False


def mark_missing_log_bases(pdf: Path, questions: list[dict]) -> None:
    doc = pymupdf.open(pdf)
    for question in questions:
        page_no = int(question.get("page") or 1)
        bbox = question.get("bbox")
        if not bbox or not (1 <= page_no <= doc.page_count):
            continue
        page = doc[page_no - 1]
        page_span_list = page_spans(page)
        anchors = question_anchors(page_span_list, page)
        anchor = next((item for item in anchors if item[0] == int(question.get("number") or 0)), None)
        if anchor:
            next_y = min((item[1] for item in anchors if item[1] > anchor[1] + 2), default=page.rect.height)
            top = anchor[1] - 2
            bottom = next_y - 2
        else:
            top = bbox[1]
            bottom = bbox[3]
        spans = [
            span
            for span in page_span_list
            if top <= span["y"] < bottom and span["x"] < page.rect.width * 0.62
        ]
        blob = " ".join(
            [
                str(question.get("stemEn") or ""),
                str(question.get("stemUr") or ""),
                *[str(item) for item in question.get("optionsEn") or []],
                *[str(item) for item in question.get("optionsUr") or []],
            ]
        )
        missing = False
        for span in spans:
            if not re.fullmatch(r"(?i)log|ln", span["text"].strip()):
                continue
            for other in spans:
                token = other["text"].strip()
                if other["size"] > span["size"] - 1.8:
                    continue
                if not re.fullmatch(r"[A-Za-z0-9]+", token):
                    continue
                dx = other["x"] - span["x1"]
                dy = other["y"] - span["y"]
                if -1.2 <= dx <= 6.5 and 1.6 <= dy <= 7.5 and not log_base_represented(blob, token):
                    missing = True
        glyphs = question.setdefault("glyphs", {})
        glyphs["logBaseMissing"] = missing
        if missing:
            reasons = list(question.get("reasons") or [])
            if "Symbol lost: log base" not in reasons:
                reasons.append("Symbol lost: log base")
            question["reasons"] = reasons
            question["valid"] = False


def render_crop(pdf: Path, page_number: int, bbox: list[float], out_path: Path) -> None:
    doc = pymupdf.open(pdf)
    page = doc[max(0, min(doc.page_count - 1, page_number - 1))]
    clip = pymupdf.Rect(*bbox)
    clip = clip & page.rect
    pix = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), clip=clip, alpha=False)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    pix.save(out_path)


def extract(pdf: Path, profile: str | None, progress: bool) -> dict:
    meta = detect_meta(pdf)
    chosen = profile or meta["profile"]
    if not chosen:
        raise SystemExit("Could not detect a parser profile from the PDF header.")
    if progress:
        emit_progress({"type": "progress", "stage": "reading", "page": 0, "pageCount": meta["pageCount"], "profile": chosen})
    extracted = run_profile(chosen, pdf)
    questions = [normalize_question(item) for item in extracted.get("questions") or [] if item.get("number")]
    questions.sort(key=lambda item: item["number"])
    attach_boxes(pdf, questions, progress)
    mark_missing_log_bases(pdf, questions)
    if progress:
        emit_progress({"type": "progress", "stage": "done", "page": meta["pageCount"], "pageCount": meta["pageCount"], "questions": len(questions)})
    return {
        "profile": chosen,
        "engine": extracted.get("engine") or chosen,
        "pageCount": extracted.get("pageCount") or meta["pageCount"],
        "headerText": extracted.get("headerText") or meta["headerText"],
        "expected": extracted.get("expected") or len(questions),
        "detect": meta,
        "questions": questions,
        "problems": extracted.get("problems") or [],
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("positional", nargs="?")
    parser.add_argument("--pdf", dest="pdf_path")
    parser.add_argument("--profile")
    parser.add_argument("--detect", action="store_true")
    parser.add_argument("--progress", action="store_true")
    parser.add_argument("--crop", action="store_true")
    parser.add_argument("--page", type=int, default=1)
    parser.add_argument("--bbox")
    parser.add_argument("--out")
    args = parser.parse_args()
    pdf = Path(args.pdf_path or args.positional or "")
    if args.detect:
        dump(detect_meta(pdf))
        return
    if args.crop:
        bbox = [float(part) for part in (args.bbox or "").split(",")]
        if len(bbox) != 4 or not args.out:
            raise SystemExit("Crop needs --bbox x0,y0,x1,y1 and --out path")
        render_crop(pdf, args.page, bbox, Path(args.out))
        dump({"ok": True, "out": args.out})
        return
    dump(extract(pdf, args.profile, args.progress))


if __name__ == "__main__":
    main()
