"""Deterministic MCQ parser: question number, stem, options A-D, answer-key cues."""

from __future__ import annotations

import re
from typing import Any

from .language import detect_language

QUESTION_RE = re.compile(
    r"^(?:Q(?:uestion)?\s*)?(\d{1,3})[\.\)\:\-]\s*(.*)$",
    re.I,
)
OPTION_RE = re.compile(
    r"^(?:[\(\[]?\s*([A-Da-d])\s*[\)\].:\-])\s*(.*)$",
)
INLINE_OPTION_RE = re.compile(
    r"(?:^|\s)[\(\[]?\s*([A-Da-d])\s*[\)\].:\-]\s*",
)
ANSWER_RE = re.compile(
    r"(?:answer|ans|key|correct)\s*[:\-]?\s*[\(\[]?\s*([A-Da-d])\s*[\)\]]?",
    re.I,
)
KEY_LINE_RE = re.compile(
    r"^\s*(\d{1,3})\s*[\.\)\:\-]?\s*[\(\[]?\s*([A-Da-d])\s*[\)\]]?\s*$",
)
LETTERS = "ABCD"


def clean_ocr_text(text: str) -> str:
    """Repair common Tesseract substitutions on science MCQ sheets."""
    out = text.replace("m/s*2", "m/s^2").replace("m*2", "m^2")
    out = out.replace("kg/ms", "kg/m s")
    return out


def _union(boxes: list[list[float]]) -> list[float] | None:
    if not boxes:
        return None
    return [
        min(b[0] for b in boxes),
        min(b[1] for b in boxes),
        max(b[2] for b in boxes),
        max(b[3] for b in boxes),
    ]


def _split_columns(lines: list[dict[str, Any]], page_width: int) -> list[list[dict[str, Any]]]:
    if len(lines) < 6:
        return [lines]
    centers = [((ln["bbox"][0] + ln["bbox"][2]) / 2.0) for ln in lines]
    mid = page_width / 2.0
    left = [ln for ln, c in zip(lines, centers) if c < mid - page_width * 0.04]
    right = [ln for ln, c in zip(lines, centers) if c > mid + page_width * 0.04]
    # Two-column if both sides have several lines and a gap near the middle.
    if len(left) >= 4 and len(right) >= 4:
        left_right_edge = max(ln["bbox"][2] for ln in left)
        right_left_edge = min(ln["bbox"][0] for ln in right)
        if right_left_edge - left_right_edge > page_width * 0.03:
            left_sorted = sorted(left, key=lambda ln: (ln["bbox"][1], ln["bbox"][0]))
            right_sorted = sorted(right, key=lambda ln: (ln["bbox"][1], ln["bbox"][0]))
            return [left_sorted, right_sorted]
    return [sorted(lines, key=lambda ln: (ln["bbox"][1], ln["bbox"][0]))]


def _parse_answer_key(lines: list[dict[str, Any]]) -> dict[int, int]:
    key: dict[int, int] = {}
    blob = "\n".join(ln["text"] for ln in lines)
    collecting = False
    for ln in lines:
        text = ln["text"].strip()
        if re.match(r"^\s*answer\s*key\s*:?\s*$", text, re.I) or re.match(r"^\s*answers?\s*:?\s*$", text, re.I):
            collecting = True
            for num, letter in re.findall(r"(\d{1,3})\s*[\.\)\:\-]?\s*([A-Da-d])\b", text):
                key[int(num)] = LETTERS.index(letter.upper())
            continue
        if collecting:
            match = KEY_LINE_RE.match(text)
            if match:
                key[int(match.group(1))] = LETTERS.index(match.group(2).upper())
                continue
            loose = re.match(r"^\s*(\d{1,3})\s*([A-Da-d8])\s*$", text)
            if loose:
                letter = loose.group(2).upper().replace("8", "B")
                if letter in LETTERS:
                    key[int(loose.group(1))] = LETTERS.index(letter)
                    continue
            pairs = re.findall(r"(\d{1,3})\s*[\.\)\:\-]?\s*([A-Da-d])\b", text)
            if pairs:
                for num, letter in pairs:
                    key[int(num)] = LETTERS.index(letter.upper())
                continue
            if QUESTION_RE.match(text):
                collecting = False
    return key


def _inline_options(text: str) -> list[tuple[str, str]]:
    matches = list(INLINE_OPTION_RE.finditer(text))
    if len(matches) < 2:
        return []
    found: list[tuple[str, str]] = []
    for i, match in enumerate(matches):
        start = match.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        found.append((match.group(1).upper(), text[start:end].strip(" .;")))
    return found


def _schema_score(stem: str, options: list[str], answer: int | None) -> float:
    score = 0.0
    if stem.strip():
        score += 25
    filled = [opt for opt in options if opt.strip()]
    score += 10 * len(filled)
    if len(set(opt.strip().lower() for opt in filled)) == 4 and len(filled) == 4:
        score += 15
    if answer in (0, 1, 2, 3):
        score += 20
    return min(100.0, score)


def parse_mcq_lines(
    lines: list[dict[str, Any]],
    page_width: int,
    page_height: int,
    mean_ocr_conf: float,
) -> list[dict[str, Any]]:
    columns = _split_columns(lines, page_width)
    answer_key = _parse_answer_key(lines)
    drafts: list[dict[str, Any]] = []

    for column in columns:
        current: dict[str, Any] | None = None

        def flush() -> None:
            nonlocal current
            if not current:
                return
            options = [clean_ocr_text(current["options"].get(letter, "")) for letter in LETTERS]
            # Pad to 4 options as required by the contract tuple.
            while len(options) < 4:
                options.append("")
            options = options[:4]
            answer = current.get("answer")
            qnum = current.get("number")
            if answer is None and qnum in answer_key:
                answer = answer_key[qnum]
            stem = clean_ocr_text(current.get("stem", "").strip())
            language = detect_language(" ".join([stem, *options]))
            reasons: list[str] = []
            if answer not in (0, 1, 2, 3):
                reasons.append("Answer key missing")
                answer = None
            if sum(1 for opt in options if opt.strip()) < 4:
                reasons.append("Only 4-option MCQs are supported in v1")
            if language in ("ur", "ar", "mixed"):
                reasons.append("Urdu/Arabic questions are coming in v1.5 — v1 imports English MCQs only")
            schema = _schema_score(stem, options, answer)
            ocr_conf = current.get("ocr_conf", mean_ocr_conf)
            confidence = max(0.0, min(100.0, min(float(ocr_conf), schema)))
            box = _union(current.get("boxes") or [])
            drafts.append(
                {
                    "questionNumber": qnum,
                    "stemEn": stem,
                    "optionsEn": options,
                    "correctOptionIndex": answer,
                    "confidence": round(confidence, 2),
                    "bboxPx": box,
                    "detectedLanguage": language,
                    "detectedQuestionType": "mcq" if sum(1 for opt in options if opt.strip()) >= 2 else "unknown",
                    "extractorReasons": reasons,
                }
            )
            current = None

        in_answer_key = False
        for line in column:
            text = line["text"].strip()
            if not text:
                continue
            if re.match(r"^\s*answer\s*key\s*:?\s*$", text, re.I):
                flush()
                in_answer_key = True
                continue
            if in_answer_key:
                continue
            qmatch = QUESTION_RE.match(text)
            if qmatch:
                flush()
                current = {
                    "number": int(qmatch.group(1)),
                    "stem": qmatch.group(2).strip(),
                    "options": {},
                    "answer": None,
                    "boxes": [line["bbox"]],
                    "ocr_confs": [line["conf"]],
                    "ocr_conf": line["conf"],
                }
                inline = _inline_options(text)
                if inline:
                    # Stem is the text before the first option marker.
                    first = INLINE_OPTION_RE.search(text)
                    if first:
                        stem_src = QUESTION_RE.match(text)
                        prefix = text[: first.start()]
                        if stem_src:
                            prefix = stem_src.group(2)
                            first2 = INLINE_OPTION_RE.search(prefix)
                            if first2:
                                prefix = prefix[: first2.start()]
                        current["stem"] = prefix.strip()
                    for letter, value in inline:
                        current["options"][letter] = value
                continue

            if current is None:
                continue

            current["boxes"].append(line["bbox"])
            current["ocr_confs"].append(line["conf"])
            current["ocr_conf"] = sum(current["ocr_confs"]) / len(current["ocr_confs"])

            answer_match = ANSWER_RE.search(text)
            opt_match = OPTION_RE.match(text)
            inline = _inline_options(text)
            if opt_match:
                letter = opt_match.group(1).upper()
                current["options"][letter] = opt_match.group(2).strip()
            elif inline:
                for letter, value in inline:
                    current["options"][letter] = value
            elif answer_match:
                current["answer"] = LETTERS.index(answer_match.group(1).upper())
            elif not current["options"]:
                current["stem"] = (current["stem"] + " " + text).strip()
            elif answer_match:
                current["answer"] = LETTERS.index(answer_match.group(1).upper())

        flush()

    drafts.sort(key=lambda row: (row["questionNumber"] is None, row["questionNumber"] or 0))
    return drafts
