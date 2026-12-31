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
# Clip failures are covered by the bank-wide pattern gates in _doubtful.
REVIEWED_DROPS = {}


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
    options_ur = [str(opt) for opt in (item.get("optionsUr") or [])]
    stem_ur = item.get("stemUr") or ""
    # The last Urdu word was joined onto the front, as in "فورسگریوی".
    if any(
        ur.startswith("فورس") and re.search(r"\bforce\b", en, re.I) and not re.match(r"force\b", en, re.I)
        for en, ur in zip(options, options_ur)
    ):
        reasons.append("doubtful urdu")
    # A comma list lost the space after the first item, or moved the last item to the front.
    if any(re.search(r"[\u0600-\u06FF]{8,}[\u0600-\u06FF]،", opt) and "، " not in opt[: opt.find("،") + 2] for opt in options_ur):
        reasons.append("doubtful urdu")
    if any("گلائیکوجنگلوکوز" in opt or re.search(r"[\u0600-\u06FF]{18,}", opt) and "کاربوہائیڈریٹ" not in opt and "کلوروفلوروکاربن" not in opt for opt in options_ur):
        reasons.append("doubtful urdu")
    # Equation blanks and the equals sign were moved to the start of the Urdu stem.
    if re.match(r"^[.=…]{2,}", stem_ur.strip()) and not re.match(r"^[.=…]", stem.strip()):
        reasons.append("doubtful urdu")
    # Isotope mass numbers were painted as subscripts, or Carbon was read as Corbin.
    if re.search(r"[A-Za-z]{2,}[₀₁₂₃₄₅₆₇₈₉]{2,}", blob) or "Corbin" in blob or re.search(r"کوبال(?!ٹ)", blob):
        reasons.append("doubtful subscript")
    if re.search(r"اجیکس|نظامم|ہوتی ہیں بہت زیادہ", blob):
        reasons.append("doubtful urdu")
    # The paper's Urdu says fats, but the English option was read as Fates.
    if re.search(r"\bFates\b", blob):
        reasons.append("doubtful latin")
    # A stray leading zero landed on an Urdu option, as in "0 ریڈیوایکٹویٹی".
    if any(re.match(r"^0\s+[\u0600-\u06FF]", opt.strip()) for opt in options_ur):
        reasons.append("doubtful urdu")
    if "فوٹوسھیس" in blob or "پینکر یاز" in blob:
        reasons.append("doubtful urdu")
    # English Suit disagrees with Urdu سوٹ on the carbon allotrope.
    if any(en.strip() == "Suit" and "سوٹ" in ur for en, ur in zip(options, options_ur)):
        reasons.append("doubtful latin")
    # English blood-group letter and the Urdu option letter do not match.
    for en, ur in zip(options, options_ur):
        if not re.search(r"group|گروپ", en + ur, re.I):
            continue
        en_ab = bool(re.search(r"\bAB\b", en))
        ur_ab = "AB" in ur
        en_b = bool(re.search(r"\bB\b", en)) and not en_ab
        ur_b = bool(re.search(r"(^|\s)B(\s|$)", ur)) and not ur_ab
        if (en_ab or ur_ab or en_b or ur_b) and (en_ab != ur_ab or en_b != ur_b):
            reasons.append("doubtful urdu")
            break
    # A digit lost the space after سے, as in "1 سے3 سال" or "16 سے20 سال".
    if re.search(r"سے\d", blob):
        reasons.append("doubtful urdu")
    # An extra alef was inserted, as in ااُنیس, ااِن, or فورااً.
    if re.search(r"اا[ُِ]|فوراا", blob):
        reasons.append("doubtful urdu")
    # A final yeh was split off the word, as in "پذیر ی".
    if re.search(r"پذیر ی", blob):
        reasons.append("doubtful urdu")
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
