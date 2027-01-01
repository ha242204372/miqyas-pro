"""Full local extract: prep -> detect -> OCR -> MCQ parse -> normalized drafts."""

from __future__ import annotations

import re
from typing import Any

from .image_prep import BadImageError, map_box_to_original, prepare_page
from .language import LATIN, detect_language, is_urdu_or_arabic_page
from .mcq_parse import parse_mcq_lines
from .ocr_engine import paddle_health, run_paddle, run_tesseract, tesseract_health
from .page_detect import looks_blank, looks_unreadable, looks_watermark_only


URDU_REASON = "Urdu/Arabic questions are coming in v1.5 — v1 imports English MCQs only"


def health(engine: str) -> dict[str, Any]:
    if engine == "paddle":
        return paddle_health()
    return tesseract_health()


def extract_page(image_bytes: bytes, engine: str = "tesseract") -> dict[str, Any]:
    prepared = prepare_page(image_bytes)
    original = prepared["original_bgr"]
    ocr_bgr = prepared["ocr_bgr"]
    warnings = list(prepared["warnings"])

    tess_lang = "eng+urd"
    if engine == "paddle":
        ocr = run_paddle(ocr_bgr)
    else:
        health_info = tesseract_health()
        if not health_info["ok"]:
            raise RuntimeError(health_info["detail"])
        langs = health_info.get("detail", "")
        ocr = run_tesseract(ocr_bgr, language="eng")
        latin_chars = len(LATIN.findall(ocr["rawText"]))
        preview_drafts = parse_mcq_lines(
            ocr["lines"],
            page_width=int(ocr_bgr.shape[1]),
            page_height=int(ocr_bgr.shape[0]),
            mean_ocr_conf=float(ocr["meanConf"]),
        )
        # English-first keeps MCQ sheets clean; retry Urdu when the page has no
        # English MCQs or almost no Latin letters.
        watermarkish = looks_watermark_only(ocr["rawText"], len(preview_drafts))
        complete_preview = [
            row
            for row in preview_drafts
            if sum(1 for opt in row.get("optionsEn") or [] if str(opt).strip()) >= 3
            and len(LATIN.findall(row.get("stemEn") or "")) >= 8
        ]
        english_paper = bool(re.search(r"\b(objective|question|marks|paper|choose)\b", ocr["rawText"], re.I))
        if "urd" in langs and not watermarkish and not english_paper and (latin_chars < 24 or not complete_preview):
            urdu_ocr = run_tesseract(ocr_bgr, language=tess_lang)
            if is_urdu_or_arabic_page(urdu_ocr["rawText"]) or (
                not complete_preview and len(urdu_ocr["rawText"]) > len(ocr["rawText"])
            ):
                ocr = urdu_ocr

    raw_text = ocr["rawText"]
    mean_conf = float(ocr["meanConf"])
    drafts_px = parse_mcq_lines(
        ocr["lines"],
        page_width=int(ocr_bgr.shape[1]),
        page_height=int(ocr_bgr.shape[0]),
        mean_ocr_conf=mean_conf,
    )
    table_lines = ocr.get("tableLines") or []
    if table_lines:
        table_drafts = parse_mcq_lines(
            table_lines,
            page_width=int(ocr_bgr.shape[1]),
            page_height=int(ocr_bgr.shape[0]),
            mean_ocr_conf=mean_conf,
        )
        def _score(rows: list) -> tuple[int, int]:
            valid = [row for row in rows if row.get("questionNumber") and 1 <= int(row["questionNumber"]) <= 20]
            complete = sum(1 for row in valid if sum(1 for opt in row.get("optionsEn") or [] if str(opt).strip()) >= 3)
            unique = len({int(row["questionNumber"]) for row in valid})
            return complete, unique

        if _score(table_drafts) > _score(drafts_px):
            drafts_px = table_drafts
            raw_text = "\n".join(line["text"] for line in table_lines)

    drafts: list[dict[str, Any]] = []
    for draft in drafts_px:
        bbox_px = draft.pop("bboxPx", None)
        bbox_norm = None
        if bbox_px:
            bbox_norm = map_box_to_original(
                bbox_px,
                prepared["inverse"],
                prepared["width"],
                prepared["height"],
            )
            # Pad slightly so the crop covers the full question block.
            pad_x = 0.012
            pad_y = 0.008
            bbox_norm = [
                max(0.0, bbox_norm[0] - pad_x),
                max(0.0, bbox_norm[1] - pad_y),
                min(1.0, bbox_norm[2] + pad_x),
                min(1.0, bbox_norm[3] + pad_y),
            ]
        draft["bboxNorm"] = bbox_norm
        drafts.append(draft)

    page_lang = detect_language(raw_text)
    english_mcqs = [
        draft
        for draft in drafts
        if draft.get("detectedLanguage") == "en" and (draft.get("stemEn") or "").strip()
    ]
    # Bilingual 9th/10th papers mix Urdu translations with English MCQs. Those stay English.
    if is_urdu_or_arabic_page(raw_text) and not english_mcqs:
        warnings.append(URDU_REASON)
        for draft in drafts:
            if URDU_REASON not in draft["extractorReasons"]:
                draft["extractorReasons"].append(URDU_REASON)
            if draft["detectedLanguage"] in ("en", "unknown", "mixed"):
                draft["detectedLanguage"] = "ur" if page_lang in ("ur", "mixed", "unknown") else page_lang

    classification = "questions_found"
    if looks_blank(original, raw_text):
        classification = "blank"
        drafts = []
    elif looks_watermark_only(raw_text, len(drafts)):
        classification = "watermark_only"
        drafts = []
    elif is_urdu_or_arabic_page(raw_text) and not drafts and not english_mcqs:
        # v1 cannot save Urdu, but the page is readable enough to flag language.
        classification = "questions_found"
        drafts = [
            {
                "questionNumber": None,
                "stemEn": "",
                "optionsEn": ["", "", "", ""],
                "correctOptionIndex": None,
                "confidence": round(max(0.0, min(100.0, mean_conf)), 2),
                "bboxNorm": [0.04, 0.04, 0.96, 0.96],
                "detectedLanguage": page_lang if page_lang != "unknown" else "ur",
                "detectedQuestionType": "unknown",
                "extractorReasons": [URDU_REASON, "Only 4-option MCQs are supported in v1"],
            }
        ]
    elif looks_unreadable(original, raw_text, mean_conf, len(drafts)):
        classification = "unreadable"
        drafts = []
    elif not drafts:
        classification = "unreadable" if raw_text.strip() else "blank"

    return {
        "pageClassification": classification,
        "rawText": raw_text,
        "drafts": drafts,
        "warnings": warnings,
        "ocrConfidence": round(mean_conf, 2),
        "width": prepared["width"],
        "height": prepared["height"],
        "engine": ocr["engine"],
    }


def extract_page_safe(image_bytes: bytes, engine: str = "tesseract") -> dict[str, Any]:
    try:
        payload = extract_page(image_bytes, engine=engine)
        return {"ok": True, **payload}
    except BadImageError as exc:
        return {"ok": False, "code": "BAD_IMAGE", "retryable": False, "message": str(exc)}
    except RuntimeError as exc:
        message = str(exc)
        code = "PROVIDER_DOWN"
        return {"ok": False, "code": code, "retryable": True, "message": message}
    except Exception as exc:  # noqa: BLE001
        return {"ok": False, "code": "PROVIDER_DOWN", "retryable": True, "message": str(exc)}
