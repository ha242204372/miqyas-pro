"""Render digital PDF pages to PNG and return text-layer word boxes.

Used by Smart Import review. No OCR and no network.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pymupdf


def main() -> None:
    if len(sys.argv) < 3:
        raise SystemExit("Usage: rasterize-pdf-pages.py <pdf> <outdir> [dpi]")
    pdf_path = Path(sys.argv[1])
    out_dir = Path(sys.argv[2])
    dpi = float(sys.argv[3]) if len(sys.argv) > 3 else 150.0
    out_dir.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(pdf_path)
    pages = []
    scale = dpi / 72.0
    matrix = pymupdf.Matrix(scale, scale)
    for index, page in enumerate(doc):
        pix = page.get_pixmap(matrix=matrix, alpha=False)
        image_name = f"page-{index + 1}.png"
        pix.save(out_dir / image_name)
        words = []
        for word in page.get_text("words"):
            words.append(
                {
                    "text": word[4],
                    "x0": round(float(word[0]), 2),
                    "y0": round(float(word[1]), 2),
                    "x1": round(float(word[2]), 2),
                    "y1": round(float(word[3]), 2),
                }
            )
        pages.append(
            {
                "pageNumber": index + 1,
                "width": round(float(page.rect.width), 2),
                "height": round(float(page.rect.height), 2),
                "imageWidth": pix.width,
                "imageHeight": pix.height,
                "file": image_name,
                "words": words,
            }
        )
    print(json.dumps({"dpi": dpi, "pages": pages}))


if __name__ == "__main__":
    main()
