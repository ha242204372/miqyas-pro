#!/usr/bin/env python3
"""Extract PDF lines for the AI-less MCQ ingest form.

Nastaleeq-safe rules:
- never sort same-line spans by raw y
- keep wrapped lines in top-to-bottom order
- strip U+200B and U+FEFF
- prefer whole-line ActualText when the PDF stores logical Urdu there
- rebuild Arabic lines right-to-left by x, without reordering by y
- rebuild Chromium Type3 Urdu from pdftotext word boxes and real space glyphs
"""

from __future__ import annotations

import html
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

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


def load_tounicode(doc: pymupdf.Document, xref: int) -> dict[int, str]:
    text = doc.xref_stream(xref).decode("latin1")
    mapping: dict[int, str] = {}
    for block in re.findall(r"beginbfchar(.*?)endbfchar", text, flags=re.S):
        for match in re.finditer(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>", block):
            src = int(match.group(1), 16)
            dst = match.group(2)
            chars = "".join(chr(int(dst[i : i + 4], 16)) for i in range(0, len(dst), 4) if i + 4 <= len(dst))
            mapping[src] = chars.replace("\x00", "")
    for block in re.findall(r"beginbfrange(.*?)endbfrange", text, flags=re.S):
        for match in re.finditer(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            start, end, base = (int(match.group(i), 16) for i in (1, 2, 3))
            if 0 <= end - start <= 10000:
                for offset, cid in enumerate(range(start, end + 1)):
                    mapping.setdefault(cid, chr(base + offset))
    return mapping


def page_font_maps(page: pymupdf.Page) -> dict[str, dict[int, str]]:
    maps: dict[str, dict[int, str]] = {}
    doc = page.parent
    for item in page.get_fonts(full=True):
        obj = doc.xref_object(item[0])
        found = re.search(r"/ToUnicode\s+(\d+)\s+0\s+R", obj)
        if found:
            maps[item[4]] = load_tounicode(doc, int(found.group(1)))
    return maps


def decode_cids(raw: str, mapping: dict[int, str]) -> str:
    chars: list[str] = []
    step = 4 if len(raw) % 4 == 0 else 2
    for index in range(0, len(raw), step):
        chars.append(mapping.get(int(raw[index : index + step], 16), ""))
    return unicodedata.normalize("NFKC", "".join(chars))


def logical_urdu_lines(page: pymupdf.Page) -> list[tuple[float, str]]:
    """Rebuild Chromium Urdu from ToUnicode glyphs.

    PyMuPDF splits the lam-alef ligature and returns کهالتا. The font map keeps
    لا together, and reading those glyphs from right to left restores کهلاتا.
    """
    maps = page_font_maps(page)
    families = {item[4]: item[3] for item in page.get_fonts()}
    if not maps:
        return []
    try:
        content = page.read_contents().decode("latin1")
    except Exception:
        return []
    font = None
    cx = cy = 0.0
    pending = None
    pieces: list[tuple[float, float, str, str]] = []
    pattern = re.compile(
        r"/(F\d+)\s+[\d.]+\s+Tf|([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+Tm|([-\d.]+)\s+([-\d.]+)\s+Td|<([0-9A-Fa-f]+)>\s*Tj|/ActualText\s*<([0-9A-Fa-f]+)>"
    )
    for match in pattern.finditer(content):
        if match.group(1):
            font = match.group(1)
        elif match.group(6) is not None:
            cx = float(match.group(6))
            cy = float(match.group(7))
        elif match.group(8) is not None:
            cx += float(match.group(8))
            cy += float(match.group(9))
        elif match.group(11):
            raw = match.group(11)
            pending = "".join(chr(int(raw[i : i + 4], 16)) for i in range(4, len(raw) - 3, 4)) if raw.upper().startswith("FEFF") else None
        elif match.group(10) and font in maps:
            text = decode_cids(match.group(10), maps[font])
            if not text.strip() and pending:
                text = unicodedata.normalize("NFKC", pending)
            pending = None
            if text:
                pieces.append((cy, cx, text, font or ""))
    if not pieces:
        return []
    pieces.sort(key=lambda item: item[0])
    clusters: list[list[tuple[float, float, str, str]]] = []
    for piece in pieces:
        if clusters and abs(piece[0] - clusters[-1][0][0]) <= 12:
            clusters[-1].append(piece)
        else:
            clusters.append([piece])
    # This Chromium export stores larger content-stream y values toward the top.
    clusters.sort(key=lambda cluster: -cluster[0][0])
    lines: list[str] = []
    for cluster in clusters:
        letters = [item for item in cluster if item[2].strip() and item[2].strip() != "ٰ"]
        adjusted = []
        for item in cluster:
            if item[2].strip() == "ٰ" and letters:
                nearest = min(letters, key=lambda letter: abs(letter[1] - item[1]))
                adjusted.append((item[0], nearest[1] - 0.05, item[2], item[3]))
            else:
                adjusted.append(item)
        ordered = sorted(adjusted, key=lambda item: -item[1])
        rebuilt: list[tuple[float, str]] = []
        index = 0
        while index < len(ordered):
            cy, cx, text, font = ordered[index]
            run = [text]
            end = index + 1
            while end < len(ordered) and ordered[end][3] == font and abs(ordered[end][1] - cx) < 0.2:
                run.append(ordered[end][2])
                end += 1
            # DejaVu paints a word at one x, last letter first, and multi-letter
            # pieces are themselves reversed.
            family = families.get(font, "")
            if "DejaVu" in family:
                run = [part if part.startswith("ل") else part[::-1] for part in reversed(run)]
            joined = "".join(run)
            # Mixed quote and ellipsis are painted in visual order.
            if "'" in joined and "." in joined:
                joined = joined[::-1]
            rebuilt.append((cx, joined))
            index = end
        logical = clean(re.sub(r"\s+", " ", "".join(text for _, text in rebuilt)))
        logical = logical.replace('" ', ' "').replace('" ', '" ').replace('"', ' "').replace('  "', ' "')
        logical = re.sub(r"\s+", " ", logical).strip()
        logical = re.sub(r"([\u0600-\u06FF])\(", r"\1 (", logical)
        logical = logical.replace("(آیت : )", "(آیت: )").replace(") آیت( :", "(آیت: )")
        logical = logical.replace(") آیت ( :", " (آیت: )").replace('مارخور "', 'مارخور" ').replace('مارخور"پڑھ', 'مارخور" پڑھ')
        logical = logical.replace("ٰتعالی", "تعالیٰ").replace("تعالٰی", "تعالیٰ")
        if is_arabic(logical) and not is_latin(logical):
            lines.append((cluster[0][0], logical))
    return lines


def apply_logical_urdu(lines: list[dict], logical: list[tuple[float, str]]) -> list[dict]:
    if not logical:
        return lines
    arabic_indexes = [index for index, line in enumerate(lines) if is_arabic(line["text"]) and not is_latin(line["text"])]
    if not arabic_indexes:
        return lines
    updated = [dict(line) for line in lines]
    # Content-stream clustering walks the page upward. Dict lines are top to bottom.
    if len(arabic_indexes) == len(logical):
        ordered = list(reversed(logical))
        pairs = list(zip(arabic_indexes, ordered))
    else:
        unused = list(logical)
        pairs = []
        for index in arabic_indexes:
            if not unused:
                break
            line_y = float(updated[index]["y"])
            best = min(range(len(unused)), key=lambda item: abs(unused[item][0] - line_y))
            pairs.append((index, unused.pop(best)))
    for index, (_y, text) in pairs:
        span = updated[index]["spans"][0] if updated[index]["spans"] else {"text": text, "x": 0, "y": updated[index]["y"]}
        updated[index] = {"text": text, "y": updated[index]["y"], "spans": [{**span, "text": text}]}
    return updated


def shattered_urdu(text: str) -> bool:
    if not is_arabic(text) or is_latin(text):
        return False
    tokens = [token for token in text.split() if is_arabic(token)]
    if len(tokens) < 4:
        return False
    short = sum(1 for token in tokens if len(re.findall(r"[\u0600-\u06FF]", token)) <= 2)
    return short / len(tokens) >= 0.45


def logical_piece(word: str) -> str:
    if re.fullmatch(r"\d+\)", word):
        return ")" + word[:-1]
    if is_arabic(word):
        return word[::-1]
    return word


def fix_type3_letters(text: str) -> str:
    text = re.sub(r"ے([ھتل])", r"\1ے", text)
    return text.replace("ٰی", "یٰ")


def pdftotext_bbox(path: Path) -> str:
    try:
        result = subprocess.run(
            ["pdftotext", "-bbox", str(path), "-"],
            check=False,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except (OSError, subprocess.TimeoutExpired):
        return ""
    return result.stdout if result.returncode == 0 else ""


def type3_urdu_lines(page: pymupdf.Page, bbox_page: str) -> list[dict]:
    words = []
    for x0, y0, x1, y1, word in re.findall(
        r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>',
        bbox_page,
    ):
        words.append({"x0": float(x0), "x1": float(x1), "y": float(y0), "y1": float(y1), "w": html.unescape(word)})
    spaces = []
    raw = page.get_text("rawdict")
    for block in raw.get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                for char in span.get("chars", []):
                    if char.get("c") == " " and not char.get("synthetic"):
                        bbox = char.get("bbox", [0, 0, 0, 0])
                        spaces.append({"x0": float(bbox[0]), "y": float(bbox[1])})
    urdu = [word for word in words if is_arabic(word["w"])]
    urdu.sort(key=lambda word: word["y"])
    groups: list[dict] = []
    for word in urdu:
        if groups and abs(word["y"] - groups[-1]["anchor"]) <= 12:
            groups[-1]["words"].append(word)
            groups[-1]["y1"] = max(groups[-1]["y1"], word["y1"])
            groups[-1]["y0"] = min(groups[-1]["y0"], word["y"])
        else:
            groups.append({"anchor": word["y"], "y0": word["y"], "y1": word["y1"], "words": [word]})
    lines: list[dict] = []
    for group in groups:
        x0 = min(word["x0"] for word in group["words"]) - 8
        x1 = max(word["x1"] for word in group["words"]) + 8
        band = []
        for word in words:
            if not (group["y0"] - 3 <= word["y"] <= group["anchor"] + 16):
                continue
            if word["x1"] < x0 or word["x0"] > x1:
                continue
            if re.search(r"[A-Za-z→]", word["w"]):
                continue
            band.append(word)
        ordered = sorted(band, key=lambda word: (-word["x1"], -word["x0"]))
        line_spaces = [space for space in spaces if group["y0"] - 6 <= space["y"] <= group["y1"] + 4]
        used: set[int] = set()
        pieces: list[str] = []
        prev = None
        for word in ordered:
            piece = logical_piece(word["w"])
            need_space = False
            if prev is not None:
                for index, space in enumerate(line_spaces):
                    if index in used:
                        continue
                    in_gap = word["x1"] <= space["x0"] <= prev["x0"] + 0.3
                    at_start = word["x0"] <= space["x0"] <= word["x1"] and space["x0"] >= word["x1"] - 1.8
                    if in_gap or at_start:
                        need_space = True
                        used.add(index)
                        break
            pieces.append((" " if need_space else "") + piece)
            prev = word
        text = fix_type3_letters(clean("".join(pieces)))
        text = re.sub(r"\s+", " ", text).strip()
        if len(re.findall(r"[\u0600-\u06FF]", text)) >= 4:
            lines.append({"text": text, "y": group["anchor"], "spans": [{"text": text, "x": x1, "y": group["anchor"]}]})
    return lines


def visual_urdu_words(bbox_page: str) -> bool:
    words = re.findall(r"<word [^>]*>(.*?)</word>", bbox_page)
    arabic = [html.unescape(word) for word in words if is_arabic(html.unescape(word))]
    if len(arabic) < 8:
        return False
    singles = sum(1 for word in arabic if len(re.findall(r"[\u0600-\u06FF]", word)) <= 1)
    return singles / len(arabic) >= 0.55


def replace_shattered_urdu(lines: list[dict], rebuilt: list[dict]) -> list[dict]:
    if not rebuilt:
        return lines
    kept = [dict(line) for line in lines if not (is_arabic(line["text"]) and not is_latin(line["text"]))]
    kept.extend(rebuilt)
    kept.sort(key=lambda line: float(line["y"]))
    return kept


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
    logical = logical_urdu_lines(page)
    extracted = apply_logical_urdu(extracted, logical)
    bbox = getattr(page, "_miqyas_bbox", "")
    if bbox and visual_urdu_words(bbox):
        extracted = replace_shattered_urdu(extracted, type3_urdu_lines(page, bbox))
    actuals = actual_lines(page)
    if logical or not actuals:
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
    bbox_pages = pdftotext_bbox(path).split("<page ")
    pages = []
    for index, page in enumerate(doc, start=1):
        if page_is_omr(page):
            pages.append({"page": index, "lines": [], "skipped": "omr"})
            continue
        page._miqyas_bbox = bbox_pages[index] if index < len(bbox_pages) else ""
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
