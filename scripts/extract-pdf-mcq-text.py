#!/usr/bin/env python3
"""Extract PDF lines for the AI-less MCQ ingest form.

Nastaleeq-safe rules:
- never sort same-line spans by raw y
- keep wrapped lines in top-to-bottom order
- strip U+200B and U+FEFF
- prefer whole-line ActualText when the PDF stores logical Urdu there
- rebuild Arabic lines right-to-left by x, without reordering by y
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pymupdf

INVISIBLE = dict.fromkeys(map(ord, "\u0000\u200b\ufeff"), None)
OMR_MARKERS = ("omr", "bubble sheet", "shade the correct circle", "answer sheet")


def clean(text: str) -> str:
    return text.translate(INVISIBLE).replace("\xa0", " ").strip()


def decode_actual(hex_text: str) -> str:
    raw = re.sub(r"\s+", "", hex_text)
    if raw.upper().startswith("FEFF"):
        chars = [chr(int(raw[i : i + 4], 16)) for i in range(4, len(raw) - 3, 4)]
        return clean("".join(chars))
    try:
        return clean(bytes.fromhex(raw).decode("latin1"))
    except ValueError:
        return ""


def usable_actual(text: str) -> bool:
    letters = re.findall(r"[\u0600-\u06FF]", text)
    return len(letters) >= 2 and len(text) >= 3


def actual_lines(page: pymupdf.Page) -> list[str]:
    try:
        content = page.read_contents().decode("latin1")
    except Exception:
        return []
    found: list[str] = []
    for match in re.finditer(r"/ActualText\s*<([0-9A-Fa-f]+)>", content):
        text = decode_actual(match.group(1))
        if usable_actual(text):
            found.append(text)
    return found


def is_arabic(text: str) -> bool:
    return bool(re.search(r"[\u0600-\u06FF]", text))


def is_latin(text: str) -> bool:
    return bool(re.search(r"[A-Za-z]", text))


def span_record(span: dict) -> dict | None:
    text = clean(span.get("text", ""))
    if not text:
        return None
    bbox = span.get("bbox", [0, 0, 0, 0])
    return {"text": text, "x": float(bbox[0]), "y": float(bbox[1])}


def logical_spans(spans: list[dict]) -> list[dict]:
    # Keep the original span sequence unless the line is Arabic-only.
    # Chrome PDFs emit those spans in visual left-to-right order.
    joined = " ".join(span["text"] for span in spans)
    if is_arabic(joined) and not is_latin(joined):
        return sorted(spans, key=lambda span: -span["x"])
    return spans


def line_text(spans: list[dict]) -> str:
    return clean(" ".join(span["text"] for span in spans if span["text"]))


def is_omr_line(text: str) -> bool:
    compact = re.sub(r"\s+", " ", text).strip().lower()
    if any(marker in compact for marker in OMR_MARKERS):
        return True
    return bool(re.search(r"\d+\s*[.)]?\s*a\s*b\s*c\s*d", compact))


def page_is_omr(page: pymupdf.Page) -> bool:
    text = page.get_text("text")
    has_questions = bool(re.search(r"\([A-D]\)", text))
    if has_questions:
        return False
    lowered = text.lower()
    if any(marker in lowered for marker in OMR_MARKERS):
        return True
    bubble_lines = sum(1 for line in text.splitlines() if re.search(r"\d+\s*[.)]?\s*a\s*b\s*c\s*d", line, flags=re.I))
    return bubble_lines >= 4


def merge_rows(lines: list[dict]) -> list[dict]:
    rows: list[dict] = []
    for line in lines:
        current = rows[-1] if rows else None
        if current and abs(float(line["y"]) - float(current["y"])) <= 3.6:
            arabic_only = is_arabic(f"{current['text']} {line['text']}") and not is_latin(f"{current['text']} {line['text']}")
            spans = [*current["spans"], *line["spans"]]
            # Keep Nastaleeq order. Order only left-to-right option rows by x.
            if not arabic_only:
                spans = sorted(spans, key=lambda span: span["x"])
            current["spans"] = spans
            current["text"] = line_text(spans)
            continue
        rows.append({"text": line["text"], "y": line["y"], "spans": list(line["spans"])})
    return rows


def page_lines(page: pymupdf.Page) -> list[dict]:
    data = page.get_text("dict")
    lines: list[tuple[float, int, dict]] = []
    order = 0
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            spans = [record for span in line.get("spans", []) if (record := span_record(span))]
            if not spans:
                continue
            ordered = logical_spans(spans)
            text = line_text(ordered)
            if not text:
                continue
            # Anchor the line with the first original span. Do not sort the line by y.
            y = float(spans[0]["y"])
            lines.append((y, order, {"text": text, "y": y, "spans": ordered}))
            order += 1
    lines.sort(key=lambda item: (item[0], item[1]))
    extracted = merge_rows([item[2] for item in lines])
    kept: list[dict] = []
    for line in extracted:
        if is_omr_line(line["text"]):
            break
        kept.append(line)
    extracted = kept
    actuals = actual_lines(page)
    if not actuals:
        return extracted
    merged: list[dict] = []
    cursor = 0
    for line in extracted:
        if (
            is_arabic(line["text"])
            and cursor < len(actuals)
            and len(actuals[cursor]) >= max(3, len(line["text"]) // 2)
        ):
            text = actuals[cursor]
            cursor += 1
            merged.append({"text": text, "y": line["y"], "spans": [{"text": text, "x": line["spans"][0]["x"], "y": line["y"]}]})
            continue
        merged.append(line)
    for text in actuals[cursor:]:
        merged.append({"text": text, "y": 0, "spans": [{"text": text, "x": 0, "y": 0}]})
    deduped: list[dict] = []
    for line in merged:
        if deduped and deduped[-1]["text"] == line["text"]:
            continue
        deduped.append(line)
    return deduped


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: extract-pdf-mcq-text.py <file.pdf>", file=sys.stderr)
        return 2
    path = Path(sys.argv[1])
    doc = pymupdf.open(path)
    if doc.page_count < 1:
        raise RuntimeError("PDF has no pages")
    pages = []
    for index, page in enumerate(doc, start=1):
        if page_is_omr(page):
            pages.append({"page": index, "lines": [], "skipped": "omr"})
            continue
        pages.append({"page": index, "lines": page_lines(page)})
    text = "\n".join(line["text"] for page in pages for line in page["lines"])
    json.dump({"pageCount": doc.page_count, "pages": pages, "text": text, "engine": "pymupdf"}, sys.stdout)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(str(exc), file=sys.stderr)
        raise SystemExit(1)
