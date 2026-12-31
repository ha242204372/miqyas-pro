#!/usr/bin/env python3
"""Extract PTB Class 9 General Science MCQs with the Biology content-stream reader.

These papers are bilingual and use the same F16 question-number anchors as
Chemistry. The answer key is the trailing number-letter block. Chemistry
filename overrides are not applied. A row with a doubtful charge, subscript,
or identical options is dropped.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/General-Science")
BANK_PATH = ROOT / "src" / "db" / "data" / "general-science-9-adnan.json"
CHAPTERS = {n: f"chapter-{n}" for n in range(1, 7)}
# Rows the 20-row clip check found doubtful. Dropped, not repaired.
REVIEWED_DROPS = {
    (1, 30): "doubtful urdu",
    (2, 24): "doubtful subscript",
    (2, 50): "doubtful urdu",
    (5, 1): "doubtful urdu",
}


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


CHEM = _load("extract_chemistry_mcqs", "extract-chemistry-mcqs.py")


def answer_key(pdf: Path) -> dict[int, str]:
    """Read only the trailing answer block, so marks like 100 are not answers."""
    text = "\n".join(page.get_text() for page in pymupdf.open(pdf))
    lines = text.splitlines()
    block: list[str] = []
    for line in reversed(lines):
        if re.fullmatch(r"\s*\d{1,3}\s+[A-D]\s*", line):
            block.append(line)
        elif block and not line.strip():
            continue
        elif block and line.strip() == "Answer Key":
            break
        elif block:
            break
    found: dict[int, str] = {}
    for line in block:
        match = re.fullmatch(r"\s*(\d{1,3})\s+([A-D])\s*", line)
        if match:
            found[int(match.group(1))] = match.group(2)
    if not found:
        raise SystemExit(f"{pdf.name}: answer key was not found")
    expected = max(found)
    missing = [n for n in range(1, expected + 1) if n not in found]
    if missing:
        raise SystemExit(f"{pdf.name}: answer key missing {missing[:12]}")
    return {n: found[n] for n in range(1, expected + 1)}


def _doubtful(item: dict) -> list[str]:
    reasons = list(item.get("reasons") or [])
    texts = [item.get("stemEn") or "", item.get("stemUr") or "", *(item.get("optionsEn") or []), *(item.get("optionsUr") or [])]
    blob = " ".join(texts)
    # A hyphen in a name was painted as a charge, as in Atta-ur⁻ Rahman.
    if re.search(r"[A-Za-z]⁻|⁻\s*[A-Za-z]", blob):
        reasons.append("doubtful charge")
    stem = item.get("stemEn") or ""
    options = [str(opt) for opt in (item.get("optionsEn") or [])]
    # A vitamin subscript landed in the option, or the stem lost B1 / B6.
    if re.search(r"Vitamin B\d|Vitamin B[₁₂₆]|B1", stem) is None and re.search(r"Vitamin B deficiency", stem):
        reasons.append("doubtful subscript")
    # A lone leading digit is a leaked subscript, as in "1 Berry Berry".
    if any(re.fullmatch(r"\d\s+(?!to\b)[A-Za-z].+", opt.strip()) for opt in options):
        reasons.append("doubtful subscript")
    vitamin_opts = [opt for opt in options if re.fullmatch(r"B(?:[₁₂₆]|\d)?", opt.strip())]
    if len(vitamin_opts) >= 3 and any(opt.strip() == "B" for opt in vitamin_opts) and any(
        re.search(r"[₁₂₆\d]", opt) for opt in vitamin_opts
    ):
        reasons.append("doubtful subscript")
    # Keep unique reasons, and keep the reader's own drop reasons.
    seen = []
    for reason in reasons:
        if reason not in seen:
            seen.append(reason)
    return seen


def extract_pdf(pdf: Path) -> dict:
    CHEM.answer_key = answer_key
    CHEM.repair_known = lambda *_args, **_kwargs: None
    extracted = CHEM.extract_pdf(pdf)
    chapter = int(re.search(r"(\d+)", pdf.stem).group(1))
    problems = []
    for item in extracted["questions"]:
        reasons = _doubtful(item)
        reviewed = REVIEWED_DROPS.get((chapter, item["number"]))
        if reviewed:
            reasons.append(reviewed)
        item["reasons"] = reasons
        item["valid"] = not reasons
        if reasons:
            problems.append(f"q{item['number']}: {', '.join(reasons)}")
    # The questions table keeps one English stem per chapter. Keep the first
    # row and drop a later row that repeats the same stem.
    seen_stems: dict[str, int] = {}
    for item in extracted["questions"]:
        if not item["valid"]:
            continue
        stem = (item.get("stemEn") or "").strip()
        if not stem:
            continue
        if stem in seen_stems:
            item["reasons"] = list(item.get("reasons") or []) + ["duplicate stem"]
            item["valid"] = False
            problems.append(f"q{item['number']}: duplicate stem")
        else:
            seen_stems[stem] = item["number"]
    extracted["problems"] = problems
    extracted["engine"] = "biology-general-science"
    return extracted


def bank_question(item: dict) -> dict:
    return {
        "number": item["number"],
        "stemEn": item["stemEn"],
        "stemUr": item["stemUr"],
        "optionsEn": item["optionsEn"],
        "optionsUr": item["optionsUr"],
        "answer": item["answer"],
        "page": item.get("page"),
    }


def write_bank(pdf_dir: Path, out_path: Path) -> dict:
    chapters = []
    total = 0
    expected_total = 0
    for number, slug in CHAPTERS.items():
        pdf = pdf_dir / f"ch{number}.pdf"
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": slug,
                "pdf": f"General-Science/{pdf.name}",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
        expected_total += extracted["expected"]
        print(
            f"ch{number}: {len(valid)}/{extracted['expected']} dropped {extracted['expected'] - len(valid)}",
            file=sys.stderr,
        )
        for problem in extracted["problems"]:
            print(f"  {problem}", file=sys.stderr)
    bank = {
        "source": "Adnan Sheeraz Test System 9 (General Science)",
        "subject": "General Science",
        "grade": "9",
        "curriculum": "ptb",
        "total": total,
        "expected": expected_total,
        "chapters": chapters,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(bank, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return bank


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--write-bank":
        pdf_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_PDF_DIR
        out_path = Path(sys.argv[3]) if len(sys.argv) > 3 else BANK_PATH
        bank = write_bank(pdf_dir, out_path)
        json.dump({"total": bank["total"], "expected": bank["expected"], "path": str(out_path)}, sys.stdout, ensure_ascii=False)
        sys.stdout.write("\n")
        return
    json.dump(extract_pdf(Path(sys.argv[1])), sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
