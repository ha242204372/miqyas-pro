"""Image decode, EXIF orientation, resize, deskew, and perspective correction."""

from __future__ import annotations

import io
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

MAX_LONG_EDGE = 2048
SCAN_DPI = 200


class BadImageError(ValueError):
    pass


def decode_image(image_bytes: bytes) -> Image.Image:
    if not image_bytes:
        raise BadImageError("Image bytes are empty.")
    try:
        image = Image.open(io.BytesIO(image_bytes))
        image.load()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise BadImageError("Image could not be decoded.") from exc
    image = ImageOps.exif_transpose(image)
    if image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    elif image.mode == "L":
        image = image.convert("RGB")
    return image


def resize_long_edge(image: Image.Image, max_long_edge: int = MAX_LONG_EDGE) -> Image.Image:
    width, height = image.size
    long_edge = max(width, height)
    if long_edge <= max_long_edge:
        return image
    scale = max_long_edge / float(long_edge)
    next_size = (max(1, int(round(width * scale))), max(1, int(round(height * scale))))
    return image.resize(next_size, Image.Resampling.LANCZOS)


def pil_to_bgr(image: Image.Image) -> np.ndarray:
    rgb = np.array(image.convert("RGB"))
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)


def bgr_to_pil(bgr: np.ndarray) -> Image.Image:
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    return Image.fromarray(rgb)


def _order_quad(pts: np.ndarray) -> np.ndarray:
    pts = pts.astype(np.float32)
    sums = pts.sum(axis=1)
    diffs = np.diff(pts, axis=1).reshape(-1)
    ordered = np.zeros((4, 2), dtype=np.float32)
    ordered[0] = pts[np.argmin(sums)]
    ordered[2] = pts[np.argmax(sums)]
    ordered[1] = pts[np.argmin(diffs)]
    ordered[3] = pts[np.argmax(diffs)]
    return ordered


def find_document_quad(bgr: np.ndarray) -> np.ndarray | None:
    """Find a large 4-corner page contour, typical of a phone photo of a sheet."""
    height, width = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blur, 40, 140)
    edges = cv2.dilate(edges, np.ones((3, 3), np.uint8), iterations=1)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return None
    image_area = float(width * height)
    best = None
    best_area = 0.0
    for contour in contours:
        area = float(cv2.contourArea(contour))
        if area < 0.35 * image_area or area > 0.98 * image_area:
            continue
        peri = cv2.arcLength(contour, True)
        approx = cv2.approxPolyDP(contour, 0.02 * peri, True)
        if len(approx) != 4:
            continue
        if area > best_area:
            best_area = area
            best = approx.reshape(4, 2)
    return best


def warp_perspective(bgr: np.ndarray, quad: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    ordered = _order_quad(quad)
    width_a = np.linalg.norm(ordered[2] - ordered[3])
    width_b = np.linalg.norm(ordered[1] - ordered[0])
    height_a = np.linalg.norm(ordered[1] - ordered[2])
    height_b = np.linalg.norm(ordered[0] - ordered[3])
    max_w = max(int(width_a), int(width_b), 1)
    max_h = max(int(height_a), int(height_b), 1)
    dest = np.array([[0, 0], [max_w - 1, 0], [max_w - 1, max_h - 1], [0, max_h - 1]], dtype=np.float32)
    matrix = cv2.getPerspectiveTransform(ordered, dest)
    warped = cv2.warpPerspective(bgr, matrix, (max_w, max_h))
    return warped, matrix


def deskew(bgr: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    gray = cv2.bitwise_not(gray)
    thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
    coords = np.column_stack(np.where(thresh > 0))
    identity = np.array([[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
    if coords.size == 0:
        return bgr, identity
    angle = cv2.minAreaRect(coords)[-1]
    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle
    if abs(angle) < 0.3 or abs(angle) > 15:
        return bgr, identity
    height, width = bgr.shape[:2]
    center = (width / 2.0, height / 2.0)
    rot = cv2.getRotationMatrix2D(center, angle, 1.0)
    rotated = cv2.warpAffine(bgr, rot, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    matrix = np.vstack([rot, [0.0, 0.0, 1.0]])
    return rotated, matrix


def normalize_illumination(bgr: np.ndarray) -> np.ndarray:
    """Flatten uneven lighting so phone photos stay readable to Tesseract."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    background = cv2.medianBlur(gray, 31)
    background = np.maximum(background, 1)
    normalized = cv2.divide(gray, background, scale=255)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(normalized)
    return cv2.cvtColor(enhanced, cv2.COLOR_GRAY2BGR)


def prepare_page(image_bytes: bytes) -> dict[str, Any]:
    """Return original oriented image plus an OCR-ready view and the transform."""
    image = resize_long_edge(decode_image(image_bytes))
    original = pil_to_bgr(image)
    working = original.copy()
    matrix = np.eye(3, dtype=np.float64)
    warnings: list[str] = []

    quad = find_document_quad(working)
    if quad is not None:
        warped, persp = warp_perspective(working, quad)
        # Only keep the warp when it changes geometry meaningfully.
        if warped.shape[0] >= 200 and warped.shape[1] >= 200:
            working = warped
            matrix = persp @ matrix
            warnings.append("perspective_corrected")

    deskewed, rot = deskew(working)
    if not np.allclose(rot, np.eye(3)):
        working = deskewed
        matrix = rot @ matrix
        warnings.append("deskewed")

    ocr_ready = normalize_illumination(working)
    inverse = np.linalg.inv(matrix)
    return {
        "original_bgr": original,
        "ocr_bgr": ocr_ready,
        "geom_bgr": working,
        "forward": matrix,
        "inverse": inverse,
        "width": int(original.shape[1]),
        "height": int(original.shape[0]),
        "warnings": warnings,
        "pil": image,
    }


def map_box_to_original(box: list[float], inverse: np.ndarray, width: int, height: int) -> list[float]:
    x0, y0, x1, y1 = box
    corners = np.array(
        [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]],
        dtype=np.float32,
    )
    mapped = cv2.perspectiveTransform(corners, inverse.astype(np.float32))[0]
    xs = mapped[:, 0]
    ys = mapped[:, 1]
    nx0 = float(np.clip(xs.min() / width, 0.0, 1.0))
    ny0 = float(np.clip(ys.min() / height, 0.0, 1.0))
    nx1 = float(np.clip(xs.max() / width, 0.0, 1.0))
    ny1 = float(np.clip(ys.max() / height, 0.0, 1.0))
    if nx1 < nx0:
        nx0, nx1 = nx1, nx0
    if ny1 < ny0:
        ny0, ny1 = ny1, ny0
    return [nx0, ny0, nx1, ny1]


def render_pdf_page(pdf_bytes: bytes, page_number: int, dpi: int = SCAN_DPI, max_long_edge: int = MAX_LONG_EDGE) -> bytes:
    import pymupdf

    if page_number < 1:
        raise BadImageError("pageNumber must be 1-based.")
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:  # noqa: BLE001
        raise BadImageError("PDF could not be opened.") from exc
    try:
        if page_number > doc.page_count:
            raise BadImageError("pageNumber is past the last page.")
        page = doc.load_page(page_number - 1)
        pix = page.get_pixmap(dpi=dpi, alpha=False)
        image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        image = resize_long_edge(image, max_long_edge)
        out = io.BytesIO()
        image.save(out, format="PNG")
        return out.getvalue()
    finally:
        doc.close()
