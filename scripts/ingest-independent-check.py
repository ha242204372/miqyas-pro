#!/usr/bin/env python3
"""Independent per-question check. Does not import the layout parser."""

from __future__ import annotations

import json
import re
import sys
import unicodedata

import pymupdf

SUPER = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")


def norm_en(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "").translate(SUPER).lower()
    return re.sub(r"[^a-z0-9]+", "", text)


def urdu_letters(text: str) -> str:
    text = unicodedata.normalize("NFKC", text or "")
    return "".join(ch for ch in text if "\u0600" <= ch <= "\u06ff")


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
            y1 = anchors[index + 1][1] - 2 if index + 1 < len(anchors) else cutoff
            region = [span for span in spans if y - 3 <= span["y"] < y1]
            latin = " ".join(span["text"] for span in region if span["x"] < 560 and "Nastaleeq" not in span["font"] and "Jameel" not in span["font"])
            urdu = "".join(span["text"] for span in region if "Nastaleeq" in span["font"] or "Jameel" in span["font"] or re.search(r"[\u0600-\u06FF]", span["text"]))
            regions[number] = {"page": page_index + 1, "latin": latin, "urdu": urdu, "y": y, "y1": y1}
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


def overlap(left: str, right: str) -> float:
    if not left or not right:
        return 0.0
    from collections import Counter

    a, b = Counter(left), Counter(right)
    shared = sum((a & b).values())
    return shared / max(len(left), 1)


def check_pdf(pdf_path: str, questions: list[dict]) -> list[dict]:
    doc = pymupdf.open(pdf_path)
    regions = page_regions(doc)
    key = answer_key(doc)
    failures = []
    for question in questions:
        number = int(question["number"])
        reasons = []
        region = regions.get(number)
        if not region:
            reasons.append("question number region was not found")
        else:
            stem = norm_en(question.get("stemEn") or "")
            if stem and stem[:18] not in norm_en(region["latin"]) and norm_en(region["latin"]).find(stem[:12]) < 0:
                reasons.append("English stem is not in this question number's region")
            for index, option in enumerate(question.get("optionsEn") or []):
                token = norm_en(option)
                if token and token not in norm_en(region["latin"]):
                    reasons.append(f"English option {'ABCD'[index]} is not in this question number's region")
                    break
            urdu = urdu_letters(question.get("stemUr") or "")
            if urdu:
                own = overlap(urdu, urdu_letters(region["urdu"]))
                neighbor = 0.0
                for other, item in regions.items():
                    if other == number:
                        continue
                    neighbor = max(neighbor, overlap(urdu, urdu_letters(item["urdu"])))
                region_letters = urdu_letters(region["urdu"])
                if own < 0.55 or neighbor > own + 0.15 or (region_letters and len(urdu) > len(region_letters) * 1.35):
                    reasons.append("Urdu stem is not paired with this question number's region")
            options_ur = [urdu_letters(item) for item in (question.get("optionsUr") or [])]
            if any(options_ur):
                joined = "".join(options_ur)
                if overlap(joined, urdu_letters(region["urdu"])) < 0.45:
                    reasons.append("Urdu options are not paired with this question number's region")
        options = [item for item in (question.get("optionsEn") or []) if str(item).strip()]
        ur_options = [item for item in (question.get("optionsUr") or []) if str(item).strip()]
        if len(options) not in (0, 4) or len(ur_options) not in (0, 4) or (len(options) != 4 and len(ur_options) != 4):
            reasons.append("option count is not 4")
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
