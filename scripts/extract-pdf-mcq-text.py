#!/usr/bin/env python3
"""Extract PDF text for the AI-less MCQ ingest form.

Nastaleeq-safe rules:
- never sort same-line spans by raw y
- keep wrapped lines in top-to-bottom order
- strip U+200B and U+FEFF
- prefer whole-line ActualText when the PDF stores logical Urdu there
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pymupdf

INVISIBLE = dict.fromkeys(map(ord, "\u200b\ufeff"), None)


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
    return len(letters) >= 1 and len(text) >= 3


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


def line_text(spans: list[dict]) -> str:
    # Keep the original span order. Sorting Nastaleeq spans by y shatters a line.
    parts = [clean(span.get("text", "")) for span in spans]
    return clean(" ".join(part for part in parts if part))


def page_lines(page: pymupdf.Page) -> list[str]:
    data = page.get_text("dict")
    lines: list[tuple[float, int, str]] = []
    order = 0
    for block in data.get("blocks", []):
        for line in block.get("lines", []):
            spans = line.get("spans", [])
            if not spans:
                continue
            text = line_text(spans)
            if not text:
                continue
            # Use the first span's baseline only as the line anchor.
            y = float(spans[0].get("bbox", [0, 0, 0, 0])[1])
            lines.append((y, order, text))
            order += 1
    lines.sort(key=lambda item: (item[0], item[1]))
    extracted = [text for _, _, text in lines]
    actuals = actual_lines(page)
    if not actuals:
        return extracted
    merged: list[str] = []
    cursor = 0
    for text in extracted:
        if re.search(r"[\u0600-\u06FF]", text) and cursor < len(actuals):
            merged.append(actuals[cursor])
            cursor += 1
            continue
        merged.append(text)
    merged.extend(actuals[cursor:])
    deduped: list[str] = []
    for text in merged:
        if deduped and deduped[-1] == text:
            continue
        deduped.append(text)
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
        pages.append({"page": index, "lines": page_lines(page)})
    text = "\n".join(line for page in pages for line in page["lines"])
    json.dump({"pageCount": doc.page_count, "pages": pages, "text": text, "engine": "pymupdf"}, sys.stdout)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:  # noqa: BLE001
        print(str(exc), file=sys.stderr)
        raise SystemExit(1)
