#!/usr/bin/env python3
"""Independent per-question check. Does not import the layout parser."""

from __future__ import annotations

import json
import re
import sys
import unicodedata

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

LETTERS = "ABCD"
SUPER_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")
SCRIPT_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁻−–", "0123456789---")
DANGLING = set("⁻−–-×xX^=/√+")


def nfkc(text: str) -> str:
    return unicodedata.normalize("NFKC", text or "")


def latin_key(text: str) -> str:
    text = nfkc(text).translate(SUPER_MAP).lower()
    return re.sub(r"[^a-z0-9]+", "", text)


def urdu_letters(text: str) -> str:
    return "".join(ch for ch in nfkc(text) if "\u0600" <= ch <= "\u06ff")


def signature(text: str) -> str:
    mapped = nfkc(text).translate(SCRIPT_MAP)
    return "".join(ch for ch in mapped if ch.isdigit() or ch in "-+×/^")


def significant(text: str) -> str:
    mapped = nfkc(text).translate(SCRIPT_MAP).lower()
    return "".join(ch for ch in mapped if ch.isalnum() or "\u0600" <= ch <= "\u06ff" or ch in "-+×/^")


def page_regions(doc: pymupdf.Document) -> dict[int, dict]:
    regions: dict[int, dict] = {}
    for page_index, page in enumerate(doc):
        spans = []
        data = page.get_text("dict")
        for block in data.get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    text = (span.get("text") or "").strip()
                    if not text:
                        continue
                    bbox = span["bbox"]
                    spans.append(
                        {
                            "text": text,
                            "x": bbox[0],
                            "x1": bbox[2],
                            "y": bbox[1],
                            "font": span.get("font") or "",
                        }
                    )
        anchors = []
        for span in spans:
            if (
                re.fullmatch(r"\d{1,3}", span["text"])
                and "Bold" in span["font"]
                and "Calibri" not in span["font"]
                and span["x"] < 36
            ):
                anchors.append((int(span["text"]), span["y"]))
        anchors.sort(key=lambda item: item[1])
        key_ys = [span["y"] for span in spans if re.search(r"answer\s*key", span["text"], re.I)]
        cutoff = min(key_ys) if key_ys else page.rect.height
        for index, (number, y) in enumerate(anchors):
            y1 = anchors[index + 1][1] - 8 if index + 1 < len(anchors) else cutoff
            letters = [
                span
                for span in spans
                if span["text"] in LETTERS and "Bold" in span["font"] and y < span["y"] < y1
            ]
            letter_y = min((span["y"] for span in letters), default=y + 16)
            # Urdu stems can sit above the question number. Include that band,
            # but stop before the previous question's option row.
            top = y - 16
            if index > 0:
                prev_letters = [
                    span["y"]
                    for span in spans
                    if span["text"] in LETTERS and "Bold" in span["font"] and anchors[index - 1][1] < span["y"] < y
                ]
                if prev_letters:
                    top = max(top, max(prev_letters) + 16)
            region = [span for span in spans if top <= span["y"] < y1]
            latin = " ".join(
                span["text"]
                for span in region
                if span["x"] < 340 and "Nastaleeq" not in span["font"] and "Jameel" not in span["font"]
            )
            urdu = "".join(
                span["text"]
                for span in region
                if "Nastaleeq" in span["font"] or "Jameel" in span["font"] or re.search(r"[\u0600-\u06FF]", span["text"])
            )
            clip = pymupdf.Rect(0, max(0, top), page.rect.width, min(page.rect.height, y1))
            regions[number] = {
                "page": page_index,
                "latin": latin,
                "urdu": urdu,
                "y": y,
                "y1": y1,
                "letter_y": letter_y,
                "letters": letters,
                "spans": region,
                "clip_text": page.get_text(clip=clip),
            }
    return regions


def answer_key(doc: pymupdf.Document) -> dict[int, str]:
    text = "\n".join(page.get_text() for page in doc)
    pairs = re.findall(r"(?m)^\s*(\d{1,3})\s+([A-D])\s*$", text)
    if len(pairs) < 4:
        pairs = re.findall(r"(?<!\d)(\d{1,3})\s+([A-D])\b", text[-2500:])
    key: dict[int, str] = {}
    for number, letter in pairs:
        key[int(number)] = letter
    return key


def dangling_stem(stem: str) -> bool:
    text = (stem or "").strip()
    if not text:
        return False
    if text[-1] in DANGLING:
        return True
    # A short fragment after a finished stem is dangling. Ordinary Urdu words
    # such as ہے are the end of the sentence, not a leaked fragment.
    closed = re.search(r"[:؟۔?][\s]*(\S+)$", text)
    if closed:
        frag = closed.group(1)
        urdu = urdu_letters(frag)
        latin = re.sub(r"[^A-Za-z]", "", frag)
        if urdu and len(urdu) < 3 and not latin:
            return True
        if latin and len(latin) == 1 and not urdu and frag not in {"A", "I"}:
            return True
    tail = re.split(r"\s+", text)[-1]
    urdu = urdu_letters(tail)
    if urdu and len(urdu) < 3 and text[-1] not in ":؟۔?" and len(re.split(r"\s+", text)) > 1:
        prev = re.split(r"\s+", text)[-2]
        if prev[-1:] in ":؟۔?":
            return True
    return False


def option_cells(region: dict) -> list[str]:
    letters = region["letters"]
    if len(letters) < 4:
        return ["", "", "", ""]
    by_letter = {}
    for span in sorted(letters, key=lambda item: item["x"]):
        by_letter.setdefault(span["text"], span)
    if any(letter not in by_letter for letter in LETTERS):
        return ["", "", "", ""]
    ordered = [by_letter[letter] for letter in LETTERS]
    cells = []
    for index, letter in enumerate(ordered):
        x0 = letter["x"] - 2
        x1 = ordered[index + 1]["x"] - 2 if index < 3 else letter["x"] + 160
        parts = []
        for span in region["spans"]:
            if span["text"] in LETTERS or re.fullmatch(r"\d{1,3}", span["text"]):
                continue
            if span["y"] < region["letter_y"] - 22:
                continue
            # Stem lines start at the left margin. Option text starts after its letter.
            if span["x"] < 33 or span["x"] < letter["x"] + 6:
                continue
            if x0 <= span["x"] < x1 and span["x"] < 600:
                if "Nastaleeq" in span["font"] or "Jameel" in span["font"]:
                    continue
                parts.append(span)
        parts.sort(key=lambda span: (span["y"], span["x"]))
        cells.append(" ".join(span["text"] for span in parts))
    return cells


def check_pdf(pdf_path: str, questions: list[dict]) -> list[dict]:
    doc = pymupdf.open(pdf_path)
    biology = bool(re.search(r"9\s*\(\s*Biology\s*\)", "\n".join(page.get_text() for page in doc), re.I))
    regions = page_regions(doc)
    key = answer_key(doc)
    failures = []
    for question in questions:
        number = int(question["number"])
        reasons = []
        region = regions.get(number)
        stem_en = question.get("stemEn") or ""
        stem_ur = question.get("stemUr") or ""
        options_en = [str(item or "") for item in (question.get("optionsEn") or [])]
        options_ur = [str(item or "") for item in (question.get("optionsUr") or [])]
        if not region:
            reasons.append("question number region was not found")
        elif biology:
            stem = latin_key(stem_en)
            page_latin = latin_key(doc[region["page"]].get_text())
            needle = stem[1:19] if stem else ""
            if needle and needle not in page_latin:
                reasons.append("English stem is not in this question number's region")
        else:
            stem_key = latin_key(stem_en)
            for index, option in enumerate(options_en):
                option_key = latin_key(option)
                if option_key and len(option_key) >= 4 and option_key in stem_key:
                    reasons.append("stem contains option text")
                    break
            if dangling_stem(stem_en) or dangling_stem(stem_ur):
                reasons.append("stem ends with a dangling symbol or fragment")
            cells = option_cells(region)
            for index, option in enumerate(options_en):
                cell_key = latin_key(cells[index])
                option_key = latin_key(option)
                if option_key and cell_key and option_key not in cell_key and cell_key not in option_key:
                    reasons.append(f"option {LETTERS[index]} is not the full text of its cell")
                    break
                if cell_key and option_key and len(cell_key) > len(option_key) + 2 and option_key in cell_key:
                    reasons.append(f"option {LETTERS[index]} is a cut fragment of its cell")
                    break
                if "∘" in option and "∘" not in cells[index] and "°" not in cells[index]:
                    reasons.append(f"option {LETTERS[index]} is not the full text of its cell")
                    break
            if stem_en and any(options_ur) and stem_ur:
                en_sig = signature(stem_en + " " + " ".join(options_en))
                ur_sig = signature(stem_ur + " " + " ".join(options_ur))
                if en_sig != ur_sig:
                    reasons.append("English and Urdu numerals or signs do not match")
            elif stem_en and stem_ur:
                if signature(stem_en) != signature(stem_ur):
                    reasons.append("English and Urdu numerals or signs do not match")
            if stem_en and stem_ur:
                for symbol in ("√", "°", "≤", "≥", "∠"):
                    if (symbol in stem_en or symbol in "".join(options_en)) and symbol not in stem_ur and symbol not in "".join(options_ur):
                        reasons.append("English and Urdu numerals or signs do not match")
                        break
                if re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", stem_en + "".join(options_en)) and not re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]", stem_ur + "".join(options_ur)):
                    reasons.append("English and Urdu numerals or signs do not match")
                for symbol in ("≠", "≤", "≥", ">", "<"):
                    if symbol in stem_en and symbol not in stem_ur:
                        reasons.append("English and Urdu numerals or signs do not match")
                        break
                if re.search(r"\(-?\d+\s*,\s*-?\d+\)", stem_en) and not re.search(r"\(-?\d+\s*,\s*-?\d+\)", stem_ur):
                    reasons.append("English and Urdu numerals or signs do not match")
                if re.search(r"\b[A-Z][a-z]?\s*[₂₃23]\b", stem_en) and re.search(r"\b[23]\s*[A-Z]", stem_ur):
                    reasons.append("English and Urdu numerals or signs do not match")
                if "⇒" in stem_en and "⇒" not in stem_ur:
                    reasons.append("English and Urdu numerals or signs do not match")
                if re.search(r"\)[A-Za-z0-9,]+\(", stem_ur):
                    reasons.append("Urdu stem is not paired with this question number's region")
            if stem_ur and not any(item.strip() for item in options_ur):
                option_urdu = urdu_letters("".join(
                    span["text"] for span in region["spans"] if span["y"] >= region["letter_y"] - 2 and span["x"] < 570
                ))
                if len(option_urdu) >= 8:
                    reasons.append("Urdu options are not paired with this question number's region")
            clip_lines = []
            for line in region["clip_text"].splitlines():
                stripped = line.strip()
                if stripped in LETTERS or stripped == str(number):
                    continue
                if re.search(r"choose the correct answer|answer\s*key", stripped, re.I):
                    continue
                if urdu_letters(stripped) and not re.search(r"[A-Za-z]", stripped) and "انتخاب" in "".join(reversed(nfkc(stripped))):
                    continue
                if "درتس" in stripped and "اختنب" in stripped:
                    continue
                # Option letters are sometimes glued to the Urdu option text.
                stripped = re.sub(r"([\u0600-\u06FF])[A-D]$", r"\1", stripped)
                if stripped == str(number):
                    continue
                stripped = re.sub(rf"^{number}(?!\d)", "", stripped)
                stripped = re.sub(rf"(?<!\d){number}$", "", stripped)
                clip_lines.append(stripped)
            clip_sig = significant("\n".join(clip_lines))
            extracted = significant(stem_en + "".join(options_en) + stem_ur + "".join(options_ur))
            # Question numbers and option letters are markers, not question text.
            clip_body = clip_sig
            missing = []
            clip_counts = {}
            for ch in clip_body:
                clip_counts[ch] = clip_counts.get(ch, 0) + 1
            extracted_counts = {}
            for ch in extracted:
                extracted_counts[ch] = extracted_counts.get(ch, 0) + 1
            for ch, count in extracted_counts.items():
                if clip_counts.get(ch, 0) < count:
                    missing.append(ch)
                    break
            if missing:
                reasons.append("extracted text has characters that are not in the question region")
            uncovered = 0
            for ch, count in clip_counts.items():
                if ch in "abcd" and count <= 2:
                    continue
                if extracted_counts.get(ch, 0) < count:
                    uncovered += count - extracted_counts.get(ch, 0)
            if uncovered > 0:
                reasons.append("question region text is not fully accounted for")
            urdu = urdu_letters(stem_ur)
            if urdu:
                region_letters = urdu_letters(region["urdu"])
                if region_letters and len(set(urdu) - set(region_letters)) > 1:
                    reasons.append("Urdu stem is not paired with this question number's region")
        filled_en = [item for item in options_en if item.strip()]
        filled_ur = [item for item in options_ur if item.strip()]
        if len(filled_en) not in (0, 4) or len(filled_ur) not in (0, 4) or (len(filled_en) != 4 and len(filled_ur) != 4):
            reasons.append("option count is not 4")
        if any(not item.strip() for item in options_en) and stem_en:
            reasons.append("an option cell is empty")
        answer = (question.get("answer") or "").strip().upper()
        expected = key.get(number)
        if expected and answer and answer != expected:
            reasons.append(f"answer {answer} does not match key {expected}")
        if expected and not answer:
            reasons.append("answer letter is missing")
        if reasons:
            failures.append({"number": number, "reasons": reasons})
    return failures


def main() -> None:
    pdf_path = sys.argv[1]
    payload = json.load(sys.stdin)
    questions = payload["questions"] if isinstance(payload, dict) else payload
    failures = check_pdf(pdf_path, questions)
    json.dump({"failed": len(failures), "failures": failures}, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
