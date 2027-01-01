"""Deterministic MCQ parser: question number, stem, options A-D, answer-key cues."""

from __future__ import annotations

import re
from typing import Any

from .language import ARABIC_SCRIPT, LATIN, detect_language

QUESTION_RE = re.compile(
    r"^(?:Q(?:uestion)?[\.\s]*)?(?:\()?(\d{1,3})(?:\.\d{1,2})?(?:\))?[\.\)\:\-\|]\s*(.*)$",
    re.I,
)
QUESTION_BARE_RE = re.compile(
    r"^(?:Q(?:uestion)?[\.\s]*)?(?:\()?(\d{1,3})(?:\.\d{1,2})?(?:\))?\s+([A-Z\"'].+)$",
)
TRAILING_QNUM_RE = re.compile(r"^(.*\S)\s+(\d{1,2})(?:\s*[-.]\s*\d{1,2})?\s*$")
OPTION_RE = re.compile(
    r"^(?:[\(\[]?\s*([A-Da-d])\s*[\)\].:\-])\s*(.*)$",
)
INLINE_OPTION_RE = re.compile(
    r"(?:^|\s)[\(\[]?\s*([A-Da-d])\s*[\)\].:\-]\s*",
)
TRAILING_OPTION_RE = re.compile(
    r"(.+?)\s*[\(\[]\s*([A-Da-d])\s*[\)\]]",
)
ANSWER_RE = re.compile(
    r"(?:answer|ans|key|correct)\s*[:\-]?\s*[\(\[]?\s*([A-Da-d])\s*[\)\]]?",
    re.I,
)
KEY_LINE_RE = re.compile(
    r"^\s*(\d{1,3})\s*[\.\)\:\-]?\s*[\(\[]?\s*([A-Da-d])\s*[\)\]]?\s*$",
)
HEADER_RE = re.compile(
    r"(roll\s*no|paper\s*code|time\s*allowed|maximum\s*marks|objective\s*type|"
    r"note\s*:|four possible|choose the right|section\s*-?\s*a|q\.?\s*paper|"
    r"academic session|group\s*-?\s*[i1]+|ssc|hssc|marks\s*:)",
    re.I,
)
LETTERS = "ABCD"


def clean_ocr_text(text: str) -> str:
    """Repair common Tesseract substitutions on science MCQ sheets."""
    out = text.replace("m/s*2", "m/s^2").replace("m*2", "m^2")
    out = out.replace("kg/ms", "kg/m s")
    return out


def strip_urdu(text: str) -> str:
    """Drop Arabic-script runs so bilingual English MCQs keep an English stem."""
    cleaned = ARABIC_SCRIPT.sub(" ", text or "")
    cleaned = re.sub(r"[|]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip(" -:\t")


def normalize_option_markers(text: str) -> str:
    """Repair common Tesseract mistakes on A-D option labels."""
    out = text
    out = re.sub(r"[\(\[]\s*8\s*[\)\]]", "(B)", out)
    out = re.sub(r"[\(\[]\s*[©¢]\s*[\)\]]", "(C)", out)
    out = re.sub(r"[\(\[]\s*[0Oo]\s*[\)\]](?=\s*[A-Za-z0-9])", "(D)", out)
    out = re.sub(r"(?:^|\s)8\s*[\)\].:\-]\s+", " (B) ", out)
    out = re.sub(r"(?:^|\s)[@]\s*[\)\].:\-]?\s+", " (A) ", out)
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
    collecting = False
    for ln in lines:
        text = normalize_option_markers(strip_urdu(ln["text"])).strip()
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
    if len(matches) >= 2:
        found: list[tuple[str, str]] = []
        leading = text[: matches[0].start()].strip(" .;|")
        letters = [match.group(1).upper() for match in matches]
        if leading and "A" not in letters:
            found.append(("A", leading))
        for i, match in enumerate(matches):
            start = match.end()
            end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
            found.append((match.group(1).upper(), text[start:end].strip(" .;|")))
        return found
    trailing = list(TRAILING_OPTION_RE.finditer(text))
    if len(trailing) >= 2:
        return [(match.group(2).upper(), match.group(1).strip(" .;|")) for match in trailing]
    return []


def _question_start(text: str) -> tuple[int, str] | None:
    raw = text.strip()
    if not raw or HEADER_RE.search(raw):
        return None
    match = QUESTION_RE.match(raw)
    if match:
        return int(match.group(1)), match.group(2).strip()
    match = QUESTION_BARE_RE.match(raw)
    if match and not OPTION_RE.match(raw):
        rest = match.group(2).strip()
        # Reject measurement lines such as "10 N and 20 N are acting..."
        if rest and not re.match(r"^[A-Z]{1,3}\b", rest) and not re.fullmatch(r"[A-Da-d]", rest):
            return int(match.group(1)), rest
    trail = TRAILING_QNUM_RE.match(raw)
    if trail and not _inline_options(raw) and len(trail.group(1)) > 12:
        return int(trail.group(2)), trail.group(1).strip()
    return None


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
    # Missing keys are the normal past-paper case; keep those rows under the 90 ready line.
    if answer not in (0, 1, 2, 3):
        score = min(score, 80)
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
            options = [clean_ocr_text(strip_urdu(current["options"].get(letter, ""))) for letter in LETTERS]
            while len(options) < 4:
                options.append("")
            options = options[:4]
            answer = current.get("answer")
            qnum = current.get("number")
            if answer is None and qnum in answer_key:
                answer = answer_key[qnum]
            stem = clean_ocr_text(strip_urdu(current.get("stem", "").strip()))
            language = detect_language(" ".join([stem, *options]))
            # Bilingual board papers still have an English MCQ; keep them English for v1.
            if stem and sum(1 for opt in options if opt.strip()) >= 2 and len(LATIN.findall(stem)) >= 8:
                language = "en"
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
            # Garbled leftover tokens should not look ready.
            blob = " ".join([stem, *options])
            if ARABIC_SCRIPT.search(blob) or len(stem) < 8:
                confidence = min(confidence, 70)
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
            text = normalize_option_markers(strip_urdu(line["text"])).strip()
            if not text:
                continue
            if re.match(r"^\s*answer\s*key\s*:?\s*$", text, re.I):
                flush()
                in_answer_key = True
                continue
            if in_answer_key:
                continue
            started = _question_start(text)
            if started:
                flush()
                number, stem = started
                current = {
                    "number": number,
                    "stem": stem,
                    "options": {},
                    "answer": None,
                    "boxes": [line["bbox"]],
                    "ocr_confs": [line["conf"]],
                    "ocr_conf": line["conf"],
                }
                inline = _inline_options(text)
                if inline:
                    first = INLINE_OPTION_RE.search(text) or TRAILING_OPTION_RE.search(text)
                    if first:
                        prefix = text[: first.start()]
                        started_prefix = _question_start(prefix + " x")
                        current["stem"] = strip_urdu(prefix)
                        if started_prefix:
                            current["stem"] = started_prefix[1]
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
            if inline:
                for letter, value in inline:
                    current["options"][letter] = value
            elif opt_match:
                letter = opt_match.group(1).upper()
                current["options"][letter] = opt_match.group(2).strip()
            elif answer_match:
                current["answer"] = LETTERS.index(answer_match.group(1).upper())
            elif not current["options"]:
                current["stem"] = (current["stem"] + " " + text).strip()

        flush()

    drafts.sort(key=lambda row: (row["questionNumber"] is None, row["questionNumber"] or 0))
    numbered = [
        row
        for row in drafts
        if (row["stemEn"] or any(row["optionsEn"]))
        and (row["questionNumber"] is None or 1 <= int(row["questionNumber"]) <= 20)
    ]
    complete = [row for row in numbered if sum(1 for opt in row["optionsEn"] if opt.strip()) >= 3]
    if len(complete) >= 4:
        return numbered
    fallback = _parse_option_blocks(lines, page_width, mean_ocr_conf, answer_key)
    fallback_complete = [row for row in fallback if sum(1 for opt in row["optionsEn"] if opt.strip()) >= 3]
    return fallback if len(fallback_complete) > len(complete) else numbered


def _looks_like_stem(text: str) -> bool:
    if not text or HEADER_RE.search(text) or _inline_options(text) or OPTION_RE.match(text):
        return False
    letters = sum(1 for c in text if c.isalpha())
    return letters >= 12


def _parse_option_blocks(
    lines: list[dict[str, Any]],
    page_width: int,
    mean_ocr_conf: float,
    answer_key: dict[int, int],
) -> list[dict[str, Any]]:
    """Group stem + following A-D lines when question numbers are missing or on the margin."""
    ordered = sorted(lines, key=lambda ln: (ln["bbox"][1], ln["bbox"][0]))
    drafts: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    next_number = 1

    def flush() -> None:
        nonlocal current, next_number
        if not current:
            return
        options = [clean_ocr_text(strip_urdu(current["options"].get(letter, ""))) for letter in LETTERS]
        stem = clean_ocr_text(strip_urdu(current.get("stem", "").strip()))
        if not stem and not any(options):
            current = None
            return
        qnum = current.get("number") or next_number
        next_number = max(next_number, int(qnum) + 1)
        answer = answer_key.get(qnum)
        reasons = []
        if answer not in (0, 1, 2, 3):
            reasons.append("Answer key missing")
            answer = None
        if sum(1 for opt in options if opt.strip()) < 4:
            reasons.append("Only 4-option MCQs are supported in v1")
        schema = _schema_score(stem, options, answer)
        ocr_conf = current.get("ocr_conf", mean_ocr_conf)
        confidence = max(0.0, min(100.0, min(float(ocr_conf), schema)))
        drafts.append(
            {
                "questionNumber": qnum,
                "stemEn": stem,
                "optionsEn": options,
                "correctOptionIndex": answer,
                "confidence": round(confidence, 2),
                "bboxPx": _union(current.get("boxes") or []),
                "detectedLanguage": "en" if stem else "unknown",
                "detectedQuestionType": "mcq" if sum(1 for opt in options if opt.strip()) >= 2 else "unknown",
                "extractorReasons": reasons,
            }
        )
        current = None

    for line in ordered:
        text = normalize_option_markers(strip_urdu(line["text"])).strip()
        if not text or HEADER_RE.search(text):
            continue
        started = _question_start(text)
        inline = _inline_options(text)
        opt_match = OPTION_RE.match(text)
        if started:
            flush()
            current = {
                "number": started[0],
                "stem": started[1],
                "options": {},
                "boxes": [line["bbox"]],
                "ocr_conf": line["conf"],
            }
            if inline:
                for letter, value in inline:
                    current["options"][letter] = value
            continue
        if current and (inline or opt_match):
            current["boxes"].append(line["bbox"])
            if inline:
                for letter, value in inline:
                    current["options"][letter] = value
            elif opt_match:
                current["options"][opt_match.group(1).upper()] = opt_match.group(2).strip()
            if sum(1 for letter in LETTERS if current["options"].get(letter)):
                current["ocr_conf"] = (current["ocr_conf"] + line["conf"]) / 2.0
            continue
        if _looks_like_stem(text):
            if current and sum(1 for letter in LETTERS if current["options"].get(letter)) >= 2:
                flush()
            if current is None:
                current = {
                    "number": None,
                    "stem": text,
                    "options": {},
                    "boxes": [line["bbox"]],
                    "ocr_conf": line["conf"],
                }
            elif not current["options"]:
                current["stem"] = (current["stem"] + " " + text).strip()
                current["boxes"].append(line["bbox"])
            continue
        if current and not current["options"]:
            current["stem"] = (current["stem"] + " " + text).strip()
            current["boxes"].append(line["bbox"])
    flush()
    return drafts
