"""Language helpers for Smart Import v1 (English MCQs; detect Urdu/Arabic)."""

from __future__ import annotations

import re

ARABIC_SCRIPT = re.compile(r"[\u0600-\u06FF]")
URDU_MARKS = re.compile(r"[ےیگچپٹڈڑں]")
LATIN = re.compile(r"[A-Za-z]")
# LATIN is imported by extract.py for the English-first OCR pass.


def arabic_ratio(text: str) -> float:
    chars = [c for c in text if not c.isspace()]
    if not chars:
        return 0.0
    arabic = sum(1 for c in chars if ARABIC_SCRIPT.match(c))
    return arabic / len(chars)


def detect_language(text: str) -> str:
    """Return en | ur | ar | mixed | unknown.

    Architecture §4.2: Arabic-script > 30% => treat as Urdu/Arabic for v1.
    """
    raw = text or ""
    ratio = arabic_ratio(raw)
    latin = len(LATIN.findall(raw))
    if ratio > 0.30:
        # v1 treats a page as Urdu/Arabic once Arabic-script letters dominate.
        # Latin OCR noise on an Urdu page should not flip the label to mixed.
        if URDU_MARKS.search(raw) or ratio >= 0.45:
            return "ur" if latin < 40 else "mixed"
        return "ar" if latin < 40 else "mixed"
    if latin >= 8:
        return "en"
    if ratio > 0:
        return "mixed" if latin else ("ur" if URDU_MARKS.search(raw) else "ar")
    if not raw.strip():
        return "unknown"
    return "unknown"


def is_urdu_or_arabic_page(text: str) -> bool:
    return arabic_ratio(text) > 0.30
