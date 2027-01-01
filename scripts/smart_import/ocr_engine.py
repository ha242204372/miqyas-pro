"""OCR engines: Tesseract 5 (required) and optional PaddleOCR."""

from __future__ import annotations

from typing import Any

import numpy as np
import pytesseract
from pytesseract import Output


def tesseract_health() -> dict[str, Any]:
    try:
        version = str(pytesseract.get_tesseract_version())
        langs = pytesseract.get_languages(config="")
        return {"ok": True, "detail": f"tesseract {version}; langs={','.join(langs)}"}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "detail": f"Tesseract is not available: {exc}"}


def paddle_health() -> dict[str, Any]:
    try:
        import paddleocr  # type: ignore  # noqa: F401
    except Exception:
        return {
            "ok": False,
            "detail": (
                "PaddleOCR is not installed. TODO: add paddleocr + paddlepaddle only if the "
                "owner accepts the extra image size; Tesseract remains the local default."
            ),
        }
    return {"ok": True, "detail": "paddleocr import succeeded"}


def _lines_from_tesseract(data: dict[str, list]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], float]:
    words: list[dict[str, Any]] = []
    n = len(data.get("text", []))
    confs: list[float] = []
    for i in range(n):
        text = str(data["text"][i] or "").strip()
        if not text:
            continue
        try:
            conf = float(data["conf"][i])
        except (TypeError, ValueError):
            conf = -1.0
        if conf < 0:
            continue
        left = int(data["left"][i])
        top = int(data["top"][i])
        width = int(data["width"][i])
        height = int(data["height"][i])
        word = {
            "text": text,
            "conf": conf,
            "bbox": [left, top, left + width, top + height],
            "block": int(data["block_num"][i]),
            "par": int(data["par_num"][i]),
            "line": int(data["line_num"][i]),
        }
        words.append(word)
        confs.append(conf)

    grouped: dict[tuple[int, int, int], list[dict[str, Any]]] = {}
    for word in words:
        key = (word["block"], word["par"], word["line"])
        grouped.setdefault(key, []).append(word)

    lines: list[dict[str, Any]] = []
    for key in sorted(grouped, key=lambda item: (min(w["bbox"][1] for w in grouped[item]), min(w["bbox"][0] for w in grouped[item]))):
        line_words = sorted(grouped[key], key=lambda w: w["bbox"][0])
        x0 = min(w["bbox"][0] for w in line_words)
        y0 = min(w["bbox"][1] for w in line_words)
        x1 = max(w["bbox"][2] for w in line_words)
        y1 = max(w["bbox"][3] for w in line_words)
        text = " ".join(w["text"] for w in line_words)
        conf = sum(w["conf"] for w in line_words) / len(line_words)
        lines.append({"text": text, "conf": conf, "bbox": [x0, y0, x1, y1], "words": line_words})

    mean_conf = sum(confs) / len(confs) if confs else 0.0
    return words, lines, mean_conf


def rebuild_lines_by_columns(words: list[dict[str, Any]], page_width: int) -> list[dict[str, Any]]:
    """Rebuild reading-order lines, splitting two-column sheets on a vertical gutter."""
    if not words:
        return []

    def line_groups(column_words: list[dict[str, Any]]) -> list[dict[str, Any]]:
        ordered = sorted(column_words, key=lambda w: ((w["bbox"][1] + w["bbox"][3]) / 2.0, w["bbox"][0]))
        lines: list[list[dict[str, Any]]] = []
        for word in ordered:
            cy = (word["bbox"][1] + word["bbox"][3]) / 2.0
            placed = False
            if lines:
                last = lines[-1]
                last_cy = sum((w["bbox"][1] + w["bbox"][3]) / 2.0 for w in last) / len(last)
                last_h = max(w["bbox"][3] - w["bbox"][1] for w in last)
                if abs(cy - last_cy) <= max(12.0, last_h * 0.7):
                    last.append(word)
                    placed = True
            if not placed:
                lines.append([word])
        built: list[dict[str, Any]] = []
        for line_words in lines:
            line_words = sorted(line_words, key=lambda w: w["bbox"][0])
            x0 = min(w["bbox"][0] for w in line_words)
            y0 = min(w["bbox"][1] for w in line_words)
            x1 = max(w["bbox"][2] for w in line_words)
            y1 = max(w["bbox"][3] for w in line_words)
            built.append(
                {
                    "text": " ".join(w["text"] for w in line_words),
                    "conf": sum(w["conf"] for w in line_words) / len(line_words),
                    "bbox": [x0, y0, x1, y1],
                    "words": line_words,
                }
            )
        return built

    centers = [((w["bbox"][0] + w["bbox"][2]) / 2.0) for w in words]
    mid = page_width / 2.0
    left = [w for w, c in zip(words, centers) if c < mid - page_width * 0.03]
    right = [w for w, c in zip(words, centers) if c > mid + page_width * 0.03]
    if len(left) >= 8 and len(right) >= 8:
        left_edge = max(w["bbox"][2] for w in left)
        right_edge = min(w["bbox"][0] for w in right)
        if right_edge - left_edge > page_width * 0.025:
            return line_groups(left) + line_groups(right)
    return line_groups(words)


def run_tesseract(bgr: np.ndarray, language: str = "eng") -> dict[str, Any]:
    rgb = bgr[:, :, ::-1]
    data = pytesseract.image_to_data(rgb, lang=language, output_type=Output.DICT)
    words, _lines, mean_conf = _lines_from_tesseract(data)
    lines = rebuild_lines_by_columns(words, page_width=int(bgr.shape[1]))
    raw_text = "\n".join(line["text"] for line in lines)
    table_lines = None
    if language == "eng":
        from .table_ocr import ocr_table_rows

        table_lines = ocr_table_rows(bgr)
    return {
        "words": words,
        "lines": lines,
        "tableLines": table_lines,
        "rawText": raw_text,
        "meanConf": mean_conf,
        "engine": "tesseract",
    }


def run_paddle(bgr: np.ndarray) -> dict[str, Any]:
    health = paddle_health()
    if not health["ok"]:
        raise RuntimeError(health["detail"])
    from paddleocr import PaddleOCR  # type: ignore

    engine = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
    result = engine.ocr(bgr, cls=True)
    lines: list[dict[str, Any]] = []
    words: list[dict[str, Any]] = []
    confs: list[float] = []
    for page in result or []:
        for item in page or []:
            box, (text, conf) = item
            xs = [p[0] for p in box]
            ys = [p[1] for p in box]
            bbox = [min(xs), min(ys), max(xs), max(ys)]
            conf_pct = float(conf) * 100.0 if float(conf) <= 1 else float(conf)
            line = {"text": str(text), "conf": conf_pct, "bbox": bbox, "words": []}
            lines.append(line)
            words.append({"text": str(text), "conf": conf_pct, "bbox": bbox, "block": 0, "par": 0, "line": len(lines)})
            confs.append(conf_pct)
    raw_text = "\n".join(line["text"] for line in lines)
    mean_conf = sum(confs) / len(confs) if confs else 0.0
    return {"words": words, "lines": lines, "rawText": raw_text, "meanConf": mean_conf, "engine": "paddle"}
