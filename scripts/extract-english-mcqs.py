#!/usr/bin/env python3
"""Extract PTB Class 9 English MCQs with the Biology content-stream reader.

These papers are English-only. Calibri is the body font, so the Biology Urdu
flag is turned off before runs are decoded. Question numbers sit on the left
and option letters are Arial Bold. Option text can wrap above and below the
letter row, so each option is read by column. A row with a missing option,
a punctuation-only stem, or broken Arabic is dropped.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

LETTERS = "ABCD"
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/english")
BANK_PATH = ROOT / "src" / "db" / "data" / "english-9-adnan.json"
CHAPTERS = {
    1: "chapter-1",
    2: "chapter-2",
    3: "chapter-3",
    4: "chapter-4",
    6: "chapter-6",
    7: "chapter-7",
    9: "chapter-9",
    11: "chapter-11",
}
HEADER = re.compile(
    r"\b(?:ADNAN|SHEERAZ|MARKS|TIME|Question No|Choose the correct answer|Answer Key|Roll No)\b|9 \(English\)"
)
ANSWER_LINE = re.compile(r"^(?:\d{1,3}\s+[A-D]\s*){2,}$")
SECTION = re.compile(
    r"^(Choose the word with correct spelling|Choose the correct meaning|Choose the correct form|"
    r"Choose the correct option according to grammar|Choose the correct option)\.?:?$",
    re.I,
)
ARABIC_LETTER = re.compile(r"[\u0600-\u06FF]")


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
# Biology marks F14 as Nastaleeq. On these papers F14 is Calibri.
BIO.URDU_FONT = "NONE"


def answer_key(pdf: Path) -> dict[int, str]:
    """Read number-letter key lines. Some chapters continue the key on the next page."""
    found: dict[int, str] = {}
    for page in pymupdf.open(pdf):
        for line in page.get_text().splitlines():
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


def _clean(text: str) -> str:
    value = (text or "").replace("\xa0", " ").replace("\u00ad", "")
    value = re.sub(r"[ \t]+", " ", value)
    value = re.sub(r"\s+([,.;:?!])", r"\1", value)
    return value.strip()


def _join_option(parts: list[str]) -> str:
    text = ""
    for part in parts:
        piece = _clean(part)
        if not piece:
            continue
        if text.endswith("-") and piece[:1].islower():
            text += piece
        elif text:
            text += " " + piece
        else:
            text = piece
    return _clean(text)


def _number_groups(runs: list[dict]) -> list[dict]:
    digits = [
        run
        for run in runs
        if run["font"] == "F15" and re.fullmatch(r"\d", run["text"].strip()) and run["x"] < 24
    ]
    digits.sort(key=lambda run: (run["y"], run["x"]))
    groups: list[list[dict]] = []
    for run in digits:
        if groups and abs(run["y"] - groups[-1][0]["y"]) < 2.5 and 0 <= run["x"] - groups[-1][-1]["x"] < 14:
            groups[-1].append(run)
        else:
            groups.append([run])
    starts = []
    for group in groups:
        label = "".join(run["text"].strip() for run in sorted(group, key=lambda run: run["x"]))
        if label.isdigit():
            starts.append({"n": int(label), "y": sum(run["y"] for run in group) / len(group)})
    starts.sort(key=lambda item: item["y"])
    return starts


def _lines(runs: list[dict]) -> list[dict]:
    lines = []
    for line in BIO.cluster_lines(runs, 3.4):
        text = _clean(BIO.join_latin(line))
        if not text:
            continue
        lines.append(
            {
                "y": sum(run["y"] for run in line) / len(line),
                "x": min(run["x"] for run in line),
                "text": text,
                "runs": line,
            }
        )
    return lines


def _letter_runs(runs: list[dict], y0: float, y1: float) -> list[dict]:
    found = [
        run
        for run in runs
        if run["font"] == "F15" and run["text"].strip() in LETTERS and y0 <= run["y"] < y1
    ]
    # One letter row: keep the earliest y that has all four letters.
    if not found:
        return []
    found.sort(key=lambda run: (run["y"], run["x"]))
    rows: list[list[dict]] = []
    for run in found:
        if rows and abs(run["y"] - rows[-1][0]["y"]) < 3:
            rows[-1].append(run)
        else:
            rows.append([run])
    for row in rows:
        letters = {run["text"].strip() for run in row}
        if letters == set(LETTERS):
            return sorted(row, key=lambda run: run["x"])
    return []


def _column_bounds(letters: list[dict]) -> list[tuple[float, float]]:
    xs = [run["x"] for run in letters]
    bounds = []
    for index, left in enumerate(xs):
        right = xs[index + 1] - 4 if index + 1 < len(xs) else left + 190
        bounds.append((left + 8, right))
    return bounds


def _in_column(run: dict, bound: tuple[float, float]) -> bool:
    return bound[0] <= run["x"] < bound[1]


def _is_section(line: dict) -> bool:
    if HEADER.search(line["text"]):
        return True
    fonts = {run["font"] for run in line["runs"] if run["text"].strip()}
    # Section titles are Calibri Bold and sit on the left margin.
    if line["x"] < 6 and fonts and fonts <= {"F10"}:
        return True
    if line["x"] > 12:
        return False
    return bool(SECTION.match(line["text"]))


def _looks_like_stem_wrap(line: dict, letters: list[dict]) -> bool:
    if any(run["font"] == "F15" and run["text"].strip() in LETTERS for run in line["runs"]):
        return False
    # Option text starts farther right than a wrapped stem.
    if line["x"] > 42:
        return False
    xs = sorted(run["x"] for run in line["runs"] if run["text"].strip())
    if len(xs) < 2:
        return line["x"] < 48
    gaps = [right - left for left, right in zip(xs, xs[1:])]
    # A wrapped stem runs across the page. Option lines leave column gaps.
    return max(gaps) < 36 and (not letters or line["y"] < letters[0]["y"] - 2)


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)
    doc = pymupdf.open(pdf)
    maps = BIO.font_maps(doc)
    questions: dict[int, dict] = {}
    problems: list[str] = []

    for page_index, page in enumerate(doc):
        runs = BIO.extract_runs(doc, page, maps)
        starts = _number_groups(runs)
        # Answer-key digits sit on the last page and have no option row.
        usable = []
        for index, start in enumerate(starts):
            y1 = starts[index + 1]["y"] - 2 if index + 1 < len(starts) else start["y"] + 90
            if _letter_runs(runs, start["y"] - 2, y1):
                usable.append(start)
        for index, start in enumerate(usable):
            n = start["n"]
            y0 = start["y"] - 3
            y1 = usable[index + 1]["y"] - 2 if index + 1 < len(usable) else start["y"] + 96
            key_line = next(
                (
                    line
                    for line in _lines([run for run in runs if start["y"] < run["y"] < y1 + 40])
                    if line["text"] == "Answer Key" or ANSWER_LINE.match(line["text"])
                ),
                None,
            )
            if key_line:
                y1 = min(y1, key_line["y"] - 2)
            letters = _letter_runs(runs, y0, y1)
            if len(letters) < 4:
                problems.append(f"ch page {page_index + 1} q{n}: found {len(letters)} option letters")
                continue
            letter_y = letters[0]["y"]
            band = [run for run in runs if y0 <= run["y"] < y1]
            lines = _lines(band)
            stem_parts: list[str] = []
            option_lines: list[dict] = []
            number_on_options = abs(start["y"] - letter_y) < 5
            for line in lines:
                if _is_section(line) or HEADER.search(line["text"]) or ANSWER_LINE.match(line["text"]):
                    continue
                if number_on_options:
                    if line["y"] >= letter_y - 8:
                        option_lines.append(line)
                    continue
                if not stem_parts and abs(line["y"] - start["y"]) < 6:
                    text = re.sub(rf"^{n}\s*", "", line["text"]).strip()
                    text = re.sub(rf"^{n}", "", text).strip()
                    if text:
                        stem_parts.append(text)
                    continue
                if stem_parts and _looks_like_stem_wrap(line, letters) and line["y"] < letter_y - 2:
                    stem_parts.append(line["text"])
                    continue
                if line["y"] >= (stem_parts and start["y"] + 4 or letter_y - 16):
                    option_lines.append(line)
            bounds = _column_bounds(letters)
            options = []
            for bound in bounds:
                pieces = []
                for line in option_lines:
                    if any(run["font"] == "F15" and run["text"].strip() in LETTERS for run in line["runs"]) and abs(line["y"] - letter_y) > 4:
                        continue
                    col_runs = [
                        run
                        for run in line["runs"]
                        if _in_column(run, bound)
                        and not (run["font"] == "F15" and run["text"].strip() in set(LETTERS) | set("0123456789"))
                    ]
                    if col_runs:
                        pieces.append(BIO.join_latin(col_runs))
                options.append(_join_option(pieces))
            stem = _clean(" ".join(stem_parts))
            stem = re.sub(rf"^{n}\s*", "", stem).strip()
            questions[n] = {
                "number": n,
                "stemEn": stem,
                "stemUr": None,
                "optionsEn": options,
                "optionsUr": None,
                "answer": key.get(n),
                "page": page_index + 1,
            }

    ordered = []
    for n in range(1, expected + 1):
        item = questions.get(n)
        if not item:
            problems.append(f"q{n}: missing")
            ordered.append(
                {
                    "number": n,
                    "stemEn": "",
                    "stemUr": None,
                    "optionsEn": ["", "", "", ""],
                    "optionsUr": None,
                    "answer": key.get(n),
                    "page": None,
                    "valid": False,
                    "reasons": ["missing"],
                }
            )
            continue
        reasons = _doubtful(item)
        item["reasons"] = reasons
        item["valid"] = not reasons
        if reasons:
            problems.append(f"q{n}: {', '.join(reasons)}")
        ordered.append(item)
    return {
        "pdf": str(pdf),
        "expected": expected,
        "questions": ordered,
        "problems": problems,
        "engine": "biology-english",
    }


def _doubtful(item: dict) -> list[str]:
    reasons: list[str] = []
    stem = item.get("stemEn") or ""
    options = [str(opt or "") for opt in (item.get("optionsEn") or [])]
    blob = " ".join([stem, *options])
    if not item.get("answer"):
        reasons.append("missing answer")
    if len(options) != 4 or any(not opt.strip() for opt in options):
        reasons.append("incomplete options")
    if len({opt.strip().lower() for opt in options if opt.strip()}) < 4:
        reasons.append("identical options")
    if re.fullmatch(r"[.\s]*", stem or ""):
        # A printed stem of only a period is not a usable question.
        if not stem.strip():
            pass
        else:
            reasons.append("doubtful stem")
    if HEADER.search(blob):
        reasons.append("header leak")
    if ARABIC_LETTER.search(stem):
        reasons.append("doubtful arabic")
    if any(HEADER.search(opt) for opt in options):
        reasons.append("header leak")
    if any(re.search(r"\b[A-D]\b", opt) and len(opt) < 3 for opt in options):
        reasons.append("doubtful option")
    # A neighbouring column leaked in, as in a stem fragment inside an option.
    if any(len(opt) > 160 for opt in options):
        reasons.append("doubtful option")
    seen = []
    for reason in reasons:
        if reason not in seen:
            seen.append(reason)
    return seen


def bank_question(item: dict) -> dict:
    return {
        "number": item["number"],
        "stemEn": item.get("stemEn") or "",
        "stemUr": None,
        "optionsEn": item.get("optionsEn") or ["", "", "", ""],
        "optionsUr": None,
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
                "pdf": f"english/{pdf.name}",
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
        "source": "Adnan Sheeraz Test System 9 (English)",
        "subject": "English",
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
