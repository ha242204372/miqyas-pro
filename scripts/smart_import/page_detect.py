"""Blank, watermark, and blur detection for Smart Import pages."""

from __future__ import annotations

import re

import cv2
import numpy as np

WATERMARK_RE = re.compile(
    r"\b(confidential|specimen|sample|watermark|draft|copy|do not copy|miqyas sample)\b",
    re.I,
)


def ink_ratio(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    small = cv2.resize(gray, (0, 0), fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    ink = np.mean(small < 200)
    return float(ink)


def image_entropy(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    small = cv2.resize(gray, (0, 0), fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    hist = cv2.calcHist([small], [0], None, [256], [0, 256]).ravel()
    total = float(hist.sum()) or 1.0
    probs = hist / total
    probs = probs[probs > 0]
    return float(-(probs * np.log2(probs)).sum())


def blur_variance(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def alphanumeric_count(text: str) -> int:
    return sum(1 for c in text if c.isalnum())


def looks_blank(bgr: np.ndarray, raw_text: str) -> bool:
    if alphanumeric_count(raw_text) >= 15:
        return False
    return ink_ratio(bgr) < 0.012 and image_entropy(bgr) < 3.2


def looks_watermark_only(raw_text: str, question_count: int) -> bool:
    if question_count > 0:
        return False
    text = (raw_text or "").strip()
    if not text:
        return False
    tokens = WATERMARK_RE.findall(text)
    alnum = alphanumeric_count(text)
    if len(tokens) >= 3 and question_count == 0:
        return True
    if tokens and alnum < 400:
        return True
    # Repeated short watermark lines with no MCQ structure.
    lines = [ln.strip().lower() for ln in text.splitlines() if ln.strip()]
    if len(lines) >= 3 and len(set(lines)) <= 3 and alnum < 800:
        return True
    return False


def looks_unreadable(bgr: np.ndarray, raw_text: str, mean_conf: float, question_count: int) -> bool:
    if question_count > 0:
        return False
    if looks_blank(bgr, raw_text):
        return False
    if blur_variance(bgr) < 18.0 and mean_conf < 45:
        return True
    if alphanumeric_count(raw_text) < 15 and ink_ratio(bgr) >= 0.012:
        return True
    if mean_conf < 25 and alphanumeric_count(raw_text) < 40:
        return True
    return False
