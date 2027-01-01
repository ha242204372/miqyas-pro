#!/usr/bin/env python3
"""JSON stdin/stdout worker for Smart Import local OCR.

Protocol (one JSON object in, one JSON object out):
  {"op":"health","engine":"tesseract"|"paddle"}
  {"op":"extract","engine":"tesseract"|"paddle","imageBase64":"..."}
  {"op":"render_pdf_page","pdfBase64":"...","pageNumber":1,"dpi":200,"maxLongEdge":2048}
"""

from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT.parent) not in sys.path:
    sys.path.insert(0, str(ROOT.parent))

from smart_import.extract import extract_page_safe, health  # noqa: E402
from smart_import.image_prep import BadImageError, render_pdf_page  # noqa: E402


def _utf8_stdio() -> None:
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            reconfigure(encoding="utf-8")


def handle(payload: dict) -> dict:
    op = str(payload.get("op") or "extract")
    engine = str(payload.get("engine") or "tesseract")
    if op == "health":
        info = health(engine)
        return {"ok": True, **info}
    if op == "render_pdf_page":
        try:
            pdf_bytes = base64.b64decode(payload.get("pdfBase64") or "")
            png = render_pdf_page(
                pdf_bytes,
                int(payload.get("pageNumber") or 1),
                dpi=int(payload.get("dpi") or 200),
                max_long_edge=int(payload.get("maxLongEdge") or 2048),
            )
            return {"ok": True, "mimeType": "image/png", "imageBase64": base64.b64encode(png).decode("ascii")}
        except BadImageError as exc:
            return {"ok": False, "code": "BAD_IMAGE", "retryable": False, "message": str(exc)}
    if op == "extract":
        try:
            image_bytes = base64.b64decode(payload.get("imageBase64") or "")
        except Exception:
            return {"ok": False, "code": "BAD_IMAGE", "retryable": False, "message": "imageBase64 is invalid."}
        return extract_page_safe(image_bytes, engine=engine)
    return {"ok": False, "code": "BAD_IMAGE", "retryable": False, "message": f"Unknown op {op}."}


def main() -> int:
    _utf8_stdio()
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw or "{}")
    except json.JSONDecodeError:
        sys.stdout.write(json.dumps({"ok": False, "code": "BAD_IMAGE", "retryable": False, "message": "Worker input was not JSON."}))
        sys.stdout.write("\n")
        return 0
    result = handle(payload if isinstance(payload, dict) else {})
    sys.stdout.write(json.dumps(result, ensure_ascii=False))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
