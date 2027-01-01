#!/usr/bin/env python3
"""Generate synthetic Smart Import fixtures. No copyrighted exam material."""

from __future__ import annotations

import json
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "tests" / "fixtures" / "smart-import"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
URDU_FONT = "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf"

QUESTIONS_A = [
    {
        "n": 1,
        "stem": "The SI unit of force is:",
        "options": ["Joule", "Newton", "Watt", "Pascal"],
        "answer": 1,
    },
    {
        "n": 2,
        "stem": "Which quantity is a vector?",
        "options": ["Mass", "Time", "Velocity", "Temperature"],
        "answer": 2,
    },
    {
        "n": 3,
        "stem": "Acceleration due to gravity is closest to:",
        "options": ["8.9 m/s^2", "9.8 m/s^2", "10.8 m/s^2", "7.8 m/s^2"],
        "answer": 1,
    },
    {
        "n": 4,
        "stem": "A newton is equal to:",
        "options": ["kg m/s", "kg m/s^2", "kg/m s", "kg m^2/s"],
        "answer": 1,
    },
]

QUESTIONS_B = [
    {
        "n": 1,
        "stem": "The powerhouse of the cell is:",
        "options": ["Nucleus", "Ribosome", "Mitochondria", "Golgi body"],
        "answer": 2,
    },
    {
        "n": 2,
        "stem": "Which gas do plants take in?",
        "options": ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"],
        "answer": 2,
    },
    {
        "n": 3,
        "stem": "The basic unit of life is:",
        "options": ["Tissue", "Organ", "Cell", "Organism"],
        "answer": 2,
    },
    {
        "n": 4,
        "stem": "DNA is found mainly in the:",
        "options": ["Cell wall", "Nucleus", "Vacuole", "Cytoplasm only"],
        "answer": 1,
    },
    {
        "n": 5,
        "stem": "Which organ pumps blood?",
        "options": ["Lung", "Liver", "Heart", "Kidney"],
        "answer": 2,
    },
    {
        "n": 6,
        "stem": "Chlorophyll is green because it reflects:",
        "options": ["Red light", "Blue light", "Green light", "Yellow light"],
        "answer": 2,
    },
]


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def urdu_font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(URDU_FONT, size)


def new_page(width: int = 1240, height: int = 1754, color=(246, 244, 236)) -> Image.Image:
    return Image.new("RGB", (width, height), color)


def draw_question_block(
    draw: ImageDraw.ImageDraw,
    q: dict,
    x: int,
    y: int,
    width: int,
    include_answer: bool,
    body: ImageFont.FreeTypeFont,
    small: ImageFont.FreeTypeFont,
) -> tuple[int, list[int]]:
    top = y
    stem_line = f"{q['n']}. {q['stem']}"
    draw.text((x, y), stem_line, fill=(18, 18, 18), font=body)
    max_w = draw.textlength(stem_line, font=body)
    y += 42
    letters = "ABCD"
    for i, option in enumerate(q["options"]):
        line = f"{letters[i]}) {option}"
        draw.text((x + 24, y), line, fill=(18, 18, 18), font=small)
        max_w = max(max_w, 24 + draw.textlength(line, font=small))
        y += 34
    if include_answer and q.get("answer") is not None:
        line = f"Answer: {letters[q['answer']]}"
        draw.text((x + 24, y), line, fill=(18, 18, 18), font=small)
        max_w = max(max_w, 24 + draw.textlength(line, font=small))
        y += 34
    y += 18
    bbox = [x - 8, top - 6, min(x + width, int(x + max_w + 16)), y - 8]
    return y, bbox


def norm_box(box: list[int], width: int, height: int) -> list[float]:
    return [
        max(0.0, box[0] / width),
        max(0.0, box[1] / height),
        min(1.0, box[2] / width),
        min(1.0, box[3] / height),
    ]


def add_scan_noise(image: Image.Image, angle: float = 1.1, blur: float = 0.45) -> Image.Image:
    rotated = image.rotate(angle, expand=False, fillcolor=image.getpixel((0, 0)))
    noisy = rotated.filter(ImageFilter.GaussianBlur(blur))
    arr = np.array(noisy).astype(np.int16)
    rng = np.random.default_rng(7)
    noise = rng.integers(-8, 9, size=arr.shape, dtype=np.int16)
    arr = np.clip(arr + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(arr)


def transform_box_rotate(box: list[int], width: int, height: int, angle_deg: float) -> list[int]:
    # PIL rotate is counter-clockwise around center; expand=False.
    theta = math.radians(-angle_deg)
    cx, cy = width / 2.0, height / 2.0
    corners = [(box[0], box[1]), (box[2], box[1]), (box[2], box[3]), (box[0], box[3])]
    xs = []
    ys = []
    for x, y in corners:
        dx, dy = x - cx, y - cy
        rx = cx + dx * math.cos(theta) - dy * math.sin(theta)
        ry = cy + dx * math.sin(theta) + dy * math.cos(theta)
        xs.append(rx)
        ys.append(ry)
    return [int(min(xs)), int(min(ys)), int(max(xs)), int(max(ys))]


def render_single_column(questions: list[dict], title: str, include_answer: bool, answer_key: bool = False) -> tuple[Image.Image, list[dict]]:
    image = new_page()
    draw = ImageDraw.Draw(image)
    body = font(28)
    small = font(24)
    draw.text((70, 48), title, fill=(10, 10, 10), font=font(32, bold=True))
    y = 120
    truth = []
    for q in questions:
        y, box = draw_question_block(draw, q, 70, y, 1080, include_answer, body, small)
        truth.append({**q, "bboxPx": box})
    if answer_key:
        y += 20
        draw.text((70, y), "Answer Key", fill=(10, 10, 10), font=font(28, bold=True))
        y += 44
        letters = "ABCD"
        for q in questions:
            draw.text((70, y), f"{q['n']}) {letters[q['answer']]}", fill=(10, 10, 10), font=small)
            y += 32
    return image, truth


def render_two_column() -> tuple[Image.Image, list[dict]]:
    image = new_page()
    draw = ImageDraw.Draw(image)
    body = font(24)
    small = font(22)
    draw.text((60, 40), "Miqyas Practice Sheet — Two Column Biology", fill=(10, 10, 10), font=font(28, bold=True))
    left = QUESTIONS_B[:3]
    right = QUESTIONS_B[3:]
    truth = []
    y = 110
    for q in left:
        y, box = draw_question_block(draw, q, 50, y, 540, True, body, small)
        truth.append({**q, "bboxPx": box})
    y = 110
    for q in right:
        y, box = draw_question_block(draw, q, 660, y, 540, True, body, small)
        truth.append({**q, "bboxPx": box})
    return image, truth


def apply_perspective(image: Image.Image, boxes: list[list[int]]) -> tuple[Image.Image, list[list[int]]]:
    src = np.array(image)
    h, w = src.shape[:2]
    canvas = np.full((h + 180, w + 180, 3), 42, dtype=np.uint8)
    src_pts = np.float32([[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]])
    dst_pts = np.float32([[90, 70], [w + 40, 110], [w + 10, h + 80], [50, h + 40]])
    matrix = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped = cv2.warpPerspective(src, matrix, (canvas.shape[1], canvas.shape[0]), borderValue=(42, 42, 42))
    mask = cv2.warpPerspective(np.full((h, w), 255, np.uint8), matrix, (canvas.shape[1], canvas.shape[0]))
    canvas[mask > 0] = warped[mask > 0]
    mapped = []
    for box in boxes:
        corners = np.float32([[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]])
        out = cv2.perspectiveTransform(corners, matrix)[0]
        mapped.append([int(out[:, 0].min()), int(out[:, 1].min()), int(out[:, 0].max()), int(out[:, 1].max())])
    return Image.fromarray(canvas), mapped


def uneven_lighting(image: Image.Image) -> Image.Image:
    arr = np.array(image).astype(np.float32)
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    gradient = 0.55 + 0.55 * (xx / max(w - 1, 1))
    arr *= gradient[..., None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def write_truth(name: str, payload: dict) -> None:
    (OUT / f"{name}.json").write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def pack_questions(truth: list[dict], width: int, height: int, boxes: list[list[int]] | None = None) -> list[dict]:
    rows = []
    for i, q in enumerate(truth):
        box = boxes[i] if boxes is not None else q["bboxPx"]
        rows.append(
            {
                "questionNumber": q["n"],
                "stemEn": q["stem"],
                "optionsEn": q["options"],
                "correctOptionIndex": q.get("answer"),
                "bboxNorm": [round(v, 6) for v in norm_box(box, width, height)],
            }
        )
    return rows


def save_png(image: Image.Image, name: str) -> None:
    image.save(OUT / f"{name}.png", format="PNG", optimize=True)


def save_scan(image: Image.Image, name: str) -> None:
    # JPEG keeps noisy scan fixtures small; PNG noise barely compresses.
    image.convert("RGB").save(OUT / f"{name}.jpg", format="JPEG", quality=86, optimize=True)


def save_jpeg(image: Image.Image, name: str, exif_orientation: int | None = None) -> None:
    path = OUT / f"{name}.jpg"
    if exif_orientation:
        exif = Image.Exif()
        exif[0x0112] = exif_orientation
        image.save(path, format="JPEG", quality=88, exif=exif)
    else:
        image.save(path, format="JPEG", quality=88)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    np.random.seed(7)

    # 1. Single-column scan with inline answers.
    img, truth = render_single_column(QUESTIONS_A, "Miqyas Practice Sheet — Forces", True)
    angle = 1.2
    scanned = add_scan_noise(img, angle=angle)
    boxes = [transform_box_rotate(q["bboxPx"], img.size[0], img.size[1], angle) for q in truth]
    save_scan(scanned, "scan-single-col")
    write_truth(
        "scan-single-col",
        {
            "id": "scan-single-col",
            "kind": "scan",
            "file": "scan-single-col.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, scanned.size[0], scanned.size[1], boxes),
        },
    )

    # 2. Two-column scan.
    img, truth = render_two_column()
    angle = -0.9
    scanned = add_scan_noise(img, angle=angle, blur=0.4)
    boxes = [transform_box_rotate(q["bboxPx"], img.size[0], img.size[1], angle) for q in truth]
    save_scan(scanned, "scan-two-col")
    write_truth(
        "scan-two-col",
        {
            "id": "scan-two-col",
            "kind": "scan",
            "file": "scan-two-col.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, scanned.size[0], scanned.size[1], boxes),
        },
    )

    # 3. Scan with a separate answer key and one missing inline answer.
    missing = [{**q, "answer": q["answer"]} for q in QUESTIONS_A]
    img, truth = render_single_column(missing, "Miqyas Practice Sheet — Answer Key Page", False, answer_key=True)
    scanned = add_scan_noise(img, angle=0.8, blur=0.35)
    boxes = [transform_box_rotate(q["bboxPx"], img.size[0], img.size[1], 0.8) for q in truth]
    save_scan(scanned, "scan-answer-key")
    write_truth(
        "scan-answer-key",
        {
            "id": "scan-answer-key",
            "kind": "scan",
            "file": "scan-answer-key.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, scanned.size[0], scanned.size[1], boxes),
        },
    )

    # 4. Scan with a missing answer on question 3.
    partial = []
    for q in QUESTIONS_A:
        item = dict(q)
        if q["n"] == 3:
            item["answer"] = None
        partial.append(item)
    img, truth = render_single_column(
        [{**q, "answer": None if q["n"] == 3 else q["answer"]} for q in QUESTIONS_A],
        "Miqyas Practice Sheet — Missing Answer",
        True,
    )
    # Redraw question 3 without an answer line: render_single_column uses include_answer True,
    # so rebuild manually.
    image = new_page()
    draw = ImageDraw.Draw(image)
    body = font(28)
    small = font(24)
    draw.text((70, 48), "Miqyas Practice Sheet — Missing Answer", fill=(10, 10, 10), font=font(32, bold=True))
    y = 120
    truth = []
    for q in QUESTIONS_A:
        include = q["n"] != 3
        y, box = draw_question_block(draw, q, 70, y, 1080, include, body, small)
        item = dict(q)
        if q["n"] == 3:
            item["answer"] = None
        item["bboxPx"] = box
        truth.append(item)
    scanned = add_scan_noise(image, angle=1.0, blur=0.4)
    boxes = [transform_box_rotate(q["bboxPx"], image.size[0], image.size[1], 1.0) for q in truth]
    save_scan(scanned, "scan-missing-answer")
    write_truth(
        "scan-missing-answer",
        {
            "id": "scan-missing-answer",
            "kind": "scan",
            "file": "scan-missing-answer.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, scanned.size[0], scanned.size[1], boxes),
        },
    )

    # 5. Phone photo with perspective.
    img, truth = render_single_column(QUESTIONS_A[:3], "Miqyas Practice Sheet — Photo Perspective", True)
    photo, boxes = apply_perspective(img, [q["bboxPx"] for q in truth])
    photo = photo.filter(ImageFilter.GaussianBlur(0.5))
    save_jpeg(photo, "photo-perspective")
    write_truth(
        "photo-perspective",
        {
            "id": "photo-perspective",
            "kind": "photo",
            "file": "photo-perspective.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, photo.size[0], photo.size[1], boxes),
        },
    )

    # 6. Phone photo stored with EXIF orientation 6 (90 CW). Pixels are rotated CCW so
    # a viewer that honours EXIF sees the upright page. Ground truth is in the
    # EXIF-oriented coordinate space used by ExtractPageInput.
    img, truth = render_single_column(QUESTIONS_A[:3], "Miqyas Practice Sheet — EXIF Orientation", True)
    stored = img.rotate(90, expand=True)  # rotate CCW so Orientation=6 restores upright
    save_jpeg(stored, "photo-exif-rotate", exif_orientation=6)
    write_truth(
        "photo-exif-rotate",
        {
            "id": "photo-exif-rotate",
            "kind": "photo",
            "file": "photo-exif-rotate.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "exifOrientation": 6,
            "questions": pack_questions(truth, img.size[0], img.size[1]),
        },
    )

    # 7. Uneven lighting photo.
    img, truth = render_single_column(QUESTIONS_A[:3], "Miqyas Practice Sheet — Uneven Light", True)
    photo = uneven_lighting(img.rotate(-1.4, expand=False, fillcolor=img.getpixel((2, 2))))
    boxes = [transform_box_rotate(q["bboxPx"], img.size[0], img.size[1], -1.4) for q in truth]
    save_jpeg(photo, "photo-uneven-light")
    write_truth(
        "photo-uneven-light",
        {
            "id": "photo-uneven-light",
            "kind": "photo",
            "file": "photo-uneven-light.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, photo.size[0], photo.size[1], boxes),
        },
    )

    # 8. Mildly blurry photo that should still be readable.
    img, truth = render_single_column(QUESTIONS_A[:3], "Miqyas Practice Sheet — Soft Focus", True)
    photo = img.filter(ImageFilter.GaussianBlur(1.15))
    photo = ImageEnhance.Contrast(photo).enhance(0.92)
    save_jpeg(photo, "photo-blurry")
    write_truth(
        "photo-blurry",
        {
            "id": "photo-blurry",
            "kind": "photo",
            "file": "photo-blurry.jpg",
            "mimeType": "image/jpeg",
            "pageClassification": "questions_found",
            "language": "en",
            "questions": pack_questions(truth, photo.size[0], photo.size[1]),
        },
    )

    # 9. Blank page.
    blank = new_page(color=(250, 250, 248))
    save_png(blank, "page-blank")
    write_truth(
        "page-blank",
        {
            "id": "page-blank",
            "kind": "blank",
            "file": "page-blank.png",
            "mimeType": "image/png",
            "pageClassification": "blank",
            "language": "unknown",
            "questions": [],
        },
    )

    # 10. Watermark-only page.
    # Repeated header-style watermark. Diagonal gray marks are often invisible to
    # Tesseract; the detector still keys off the repeated CONFIDENTIAL/SPECIMEN strings.
    composed = new_page()
    draw = ImageDraw.Draw(composed)
    wm_font = font(48, bold=True)
    for y in range(80, composed.size[1] - 40, 150):
        draw.text((70, y), "CONFIDENTIAL  ·  SPECIMEN COPY", fill=(110, 110, 110), font=wm_font)
    save_png(composed, "page-watermark")
    write_truth(
        "page-watermark",
        {
            "id": "page-watermark",
            "kind": "watermark",
            "file": "page-watermark.png",
            "mimeType": "image/png",
            "pageClassification": "watermark_only",
            "language": "en",
            "questions": [],
        },
    )

    # 11. Urdu-script page.
    urdu = new_page()
    draw = ImageDraw.Draw(urdu)
    ufont = urdu_font(40)
    lines = [
        "مشقی پرچہ — طبیعیات",
        "1. قوت کا SI اکائی کیا ہے؟",
        "A) جول",
        "B) نیوٹن",
        "C) واٹ",
        "D) پاسکل",
        "2. سمتیہ مقدار کون سی ہے؟",
        "A) کمیت",
        "B) وقت",
        "C) ولاسٹی",
        "D) درجہ حرارت",
    ]
    y = 80
    for line in lines:
        draw.text((80, y), line, fill=(20, 20, 20), font=ufont)
        y += 70
    save_png(urdu, "page-urdu")
    write_truth(
        "page-urdu",
        {
            "id": "page-urdu",
            "kind": "urdu",
            "file": "page-urdu.png",
            "mimeType": "image/png",
            "pageClassification": "questions_found",
            "language": "ur",
            "questions": [
                {
                    "questionNumber": 1,
                    "stemEn": "",
                    "optionsEn": ["", "", "", ""],
                    "correctOptionIndex": None,
                    "bboxNorm": [0.04, 0.04, 0.96, 0.96],
                }
            ],
        },
    )

    index = {
        "fixtures": [
            "scan-single-col",
            "scan-two-col",
            "scan-answer-key",
            "scan-missing-answer",
            "photo-perspective",
            "photo-exif-rotate",
            "photo-uneven-light",
            "photo-blurry",
            "page-blank",
            "page-watermark",
            "page-urdu",
        ]
    }
    (OUT / "index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote fixtures to {OUT}")


if __name__ == "__main__":
    main()
