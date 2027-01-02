"""OCR Punjab-board MCQ tables by row bands when a grid is present."""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np
import pytesseract
from pytesseract import Output


def _line_positions(mask: np.ndarray, axis: int, min_frac: float) -> list[int]:
    proj = mask.mean(axis=axis)
    thresh = 255 * min_frac
    positions: list[int] = []
    in_run = False
    start = 0
    for i, value in enumerate(proj):
        if value >= thresh and not in_run:
            in_run = True
            start = i
        elif value < thresh and in_run:
            in_run = False
            positions.append((start + i) // 2)
    if in_run:
        positions.append((start + len(proj) - 1) // 2)
    return positions


def detect_table_rows(bgr: np.ndarray) -> list[tuple[int, int]]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    horiz_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(30, bgr.shape[1] // 18), 1))
    horiz = cv2.morphologyEx(binary, cv2.MORPH_OPEN, horiz_kernel)
    ys = _line_positions(horiz, axis=1, min_frac=0.28)
    if len(ys) < 6:
        return []
    rows: list[tuple[int, int]] = []
    for top, bottom in zip(ys, ys[1:]):
        if bottom - top >= 18:
            rows.append((top, bottom))
    return rows


def ocr_table_rows(bgr: np.ndarray) -> list[dict[str, Any]] | None:
    rows = detect_table_rows(bgr)
    if len(rows) < 6:
        return None
    lines: list[dict[str, Any]] = []
    for top, bottom in rows:
        pad = 2
        y0 = max(0, top + pad)
        y1 = min(bgr.shape[0], bottom - pad)
        crop = bgr[y0:y1, :]
        if crop.size == 0:
            continue
        text = pytesseract.image_to_string(crop[:, :, ::-1], lang="eng", config="--psm 6").strip()
        text = " ".join(text.split())
        if not text:
            continue
        lines.append(
            {
                "text": text,
                "conf": 70.0,
                "bbox": [0, y0, bgr.shape[1] - 1, y1],
                "words": [],
            }
        )
    return lines or None
