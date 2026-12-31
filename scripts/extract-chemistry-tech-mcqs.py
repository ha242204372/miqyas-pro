#!/usr/bin/env python3
"""Extract PTB Class 9 Chemistry-Tech MCQs with the Biology content-stream reader.

Chapter 1 is bilingual. Chapters 2-11 are Urdu-only and right-to-left.
Question numbers sit on the right edge. Two-digit numbers are split in the
content stream, so those digit runs are joined before the page coordinates
are mapped. Option cells are paired by x-position in RTL order. A row with a
doubtful formula, subscript, charge, arrow, or Urdu reading is dropped.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path

import pymupdf

LETTERS = "ABCD"
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/Chemistry-Tech")
BANK_PATH = ROOT / "src" / "db" / "data" / "chemistry-tech-9-adnan.json"
CHAPTERS = {n: f"chapter-{n}" for n in range(1, 12)}
REVIEWED_DROPS = {
    (2, 1): "doubtful urdu",
    (5, 2): "doubtful urdu",
    (5, 10): "doubtful formula",
    (7, 10): "doubtful charge",
    (9, 1): "doubtful urdu",
    (2, 5): "doubtful superscript",
    (4, 4): "doubtful urdu",
    (11, 1): "doubtful urdu",
    (3, 1): "doubtful urdu",
}
SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉"
SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻"
FORMULA_MARK = re.compile(rf"[{SUBSCRIPT}{SUPERSCRIPT}→⇌]")
URDU_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
LATIN_WORD = re.compile(r"[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻→⇌×]")


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
CHEM = _load("extract_chemistry_mcqs", "extract-chemistry-mcqs.py")


def answer_key(pdf: Path) -> dict[int, str]:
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
        # Chapter 1 prints the key before the Answer Key label.
        for number, letter in re.findall(r"(?m)^\s*(\d{1,3})\s+([A-D])\s*$", text):
            found[int(number)] = letter
    if not found:
        raise SystemExit(f"{pdf.name}: answer key was not found")
    expected = max(found)
    missing = [n for n in range(1, expected + 1) if n not in found]
    if missing:
        raise SystemExit(f"{pdf.name}: answer key missing {missing[:12]}")
    return {n: found[n] for n in range(1, expected + 1)}


def _latinish(text: str) -> bool:
    value = (text or "").strip()
    if not value or re.search(r"[\u0600-\u06FF]", value):
        return False
    return bool(LATIN_WORD.search(value) or value in {"+", "−", "-", "=", "×", "(", ")", "½"})


def _number_token(text: str) -> str | None:
    value = (text or "").strip().translate(URDU_DIGITS)
    if re.fullmatch(r"\d{1,3}", value):
        return value
    return None


def _content_numbers(runs: list[dict]) -> list[dict]:
    """Join split digit runs on the right edge into one question number."""
    digits = [
        run
        for run in runs
        if not run["urdu"] and _number_token(run["text"]) and run["x"] > 740
    ]
    digits.sort(key=lambda run: (run["y"], run["x"]))
    groups: list[list[dict]] = []
    for run in digits:
        if groups and abs(run["y"] - groups[-1][0]["y"]) < 2 and run["x"] - groups[-1][-1]["x"] < 18:
            groups[-1].append(run)
        else:
            groups.append([run])
    numbers = []
    for group in groups:
        label = "".join(_number_token(run["text"]) or "" for run in group)
        if label:
            numbers.append({"text": label, "x": group[0]["x"], "y": group[0]["y"]})
    return numbers


def _page_numbers(page, key: dict[int, str]) -> list[dict]:
    found = []
    # Span boxes keep the right-edge x. Word boxes sometimes move that digit left.
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                label = _number_token(span["text"])
                if not label or int(label) not in key:
                    continue
                x0, y0, x1, _y1 = span["bbox"]
                if x0 < 570 or x1 < 572:
                    continue
                found.append({"text": label, "x": x0, "y": y0, "x1": x1})
    found.sort(key=lambda item: item["y"])
    # Keep a number only when its option row follows, so the answer key is ignored.
    letters = [
        word
        for word in page.get_text("words")
        if word[4] in LETTERS and 100 < word[0] < 590
    ]
    anchored = []
    for index, item in enumerate(found):
        next_y = found[index + 1]["y"] if index + 1 < len(found) else item["y"] + 80
        below = [letter for letter in letters if item["y"] + 3 < letter[1] < min(next_y - 1, item["y"] + 70)]
        if len({letter[4] for letter in below}) == 4:
            anchored.append(item)
    return anchored


def _option_rows(page) -> list[list]:
    """Group A-D even when one Nastaleeq option letter sits on a higher baseline."""
    letters = [
        word
        for word in page.get_text("words")
        if word[4] in LETTERS and 100 < word[0] < 590
    ]
    letters.sort(key=lambda word: (word[1], -word[0]))
    clusters: list[list] = []
    for letter in letters:
        if clusters and abs(letter[1] - clusters[-1][0][1]) <= 16:
            clusters[-1].append(letter)
        else:
            clusters.append([letter])
    expected_x = {"A": 580.0, "B": 431.0, "C": 283.0, "D": 134.0}
    rows = []
    for cluster in clusters:
        picked = []
        for label in LETTERS:
            cands = [item for item in cluster if item[4] == label and abs(item[0] - expected_x[label]) < 24]
            if not cands:
                picked = []
                break
            picked.append(min(cands, key=lambda item: abs(item[0] - expected_x[label])))
        if len(picked) == 4:
            rows.append(picked)
    return rows


def _map_runs(page, runs: list[dict], key: dict[int, str]) -> list[dict] | None:
    page_nums = _page_numbers(page, key)
    content_nums = _content_numbers(runs)
    pairs = []
    used: set[int] = set()
    for content in content_nums:
        cands = [
            (index, item)
            for index, item in enumerate(page_nums)
            if item["text"] == content["text"] and index not in used
        ]
        if not cands:
            continue
        index, item = min(cands, key=lambda pair: abs(pair[1]["y"] - content["y"] * 0.75))
        used.add(index)
        pairs.append((content, item))
    if not pairs:
        return None
    scale_x = pairs[0][1]["x"] / pairs[0][0]["x"]
    if len(pairs) >= 2 and abs(pairs[-1][0]["y"] - pairs[0][0]["y"]) > 1:
        scale_y = (pairs[-1][1]["y"] - pairs[0][1]["y"]) / (pairs[-1][0]["y"] - pairs[0][0]["y"])
    else:
        scale_y = scale_x
    intercept = pairs[0][1]["y"] - scale_y * pairs[0][0]["y"]
    return [{**run, "x": run["x"] * scale_x, "y": run["y"] * scale_y + intercept} for run in runs]


def _latin_words(page) -> list[dict]:
    words = []
    for word in page.get_text("words"):
        text = word[4].strip()
        if not _latinish(text):
            continue
        if text in LETTERS and 100 < word[0] < 590:
            continue
        if _number_token(text) and word[0] > 570:
            continue
        words.append({"x": word[0], "x1": word[2], "y": word[1], "text": text})
    return words


def _urdu_runs(converted: list[dict], latin_words: list[dict]) -> list[dict]:
    kept = []
    for run in converted:
        if not run["urdu"]:
            continue
        token = run["text"].strip()
        if token and re.fullmatch(r"[A-Za-z0-9+\-−–=()½]+", token):
            covered = any(
                word["x"] - 3 <= run["x"] <= word["x1"] + 10 and abs(word["y"] - run["y"]) <= 7
                for word in latin_words
            )
            if covered:
                continue
        kept.append(run)
    return kept


def _join_latin(words: list[dict]) -> str:
    ordered = sorted(words, key=lambda word: word["x"])
    return re.sub(r"\s+", " ", " ".join(word["text"] for word in ordered)).strip()


def _join_line(urdu: list[dict], latin: list[dict]) -> str:
    if latin and any("→" in word["text"] or "⇌" in word["text"] for word in latin):
        urdu_text = BIO.join_urdu(urdu) if urdu else ""
        equation = _join_latin(latin)
        if urdu and latin and min(word["x"] for word in latin) > min(run["x"] for run in urdu):
            return re.sub(r"\s+", " ", f"{equation} {urdu_text}").strip()
        return re.sub(r"\s+", " ", f"{urdu_text} {equation}").strip()
    items = [("U", run["x"], run) for run in urdu] + [("L", word["x"], word) for word in latin]
    if not items:
        return ""
    items.sort(key=lambda item: item[1])
    groups: list[list] = []
    for kind, _x, obj in items:
        if groups and groups[-1][0] == kind:
            groups[-1][1].append(obj)
        else:
            groups.append([kind, [obj]])
    parts = []
    for kind, group in reversed(groups):
        parts.append(BIO.join_urdu(group) if kind == "U" else _join_latin(group))
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


def _lines(urdu: list[dict], latin: list[dict]) -> str:
    points = [(run["y"], "u", run) for run in urdu] + [(word["y"], "l", word) for word in latin]
    points.sort(key=lambda item: item[0])
    bands: list[list] = []
    for y, kind, obj in points:
        if bands and abs(y - bands[-1][0]) <= 4.4:
            bands[-1][1].append((kind, obj))
        else:
            bands.append([y, [(kind, obj)]])
    parts = []
    for _y, items in bands:
        text = _join_line(
            [obj for kind, obj in items if kind == "u"],
            [obj for kind, obj in items if kind == "l"],
        )
        if text:
            parts.append(text)
    return re.sub(r"\s+", " ", " ".join(parts)).strip()


def _polish(text: str) -> str:
    value = (text or "").replace("->", "→").replace("=>", "→").replace("⟶", "→")
    value = value.replace("\u200b", "").replace("\ufeff", "")
    return re.sub(r"\s+", " ", value).strip()


def _page_formulas(words: list[dict]) -> list[str]:
    found = []
    for word in words:
        text = word["text"]
        if FORMULA_MARK.search(text) or re.search(r"[A-Z][a-z]?\d", text):
            if text not in found:
                found.append(text)
    return found


def _flat(text: str) -> str:
    table = str.maketrans("₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹", "01234567890123456789")
    return re.sub(r"\s+", "", (text or "").translate(table))


def _formula_present(formula: str, text: str) -> bool:
    if formula in (text or ""):
        return True
    return bool(FORMULA_MARK.search(formula) and FORMULA_MARK.search(text or "") and _flat(formula) in _flat(text))


def _assign_questions(page, key: dict[int, str]) -> list[dict]:
    """Anchor on right-edge numbers, or on four-cell option rows when a number is missing."""
    numbers = _page_numbers(page, key)
    rows = _option_rows(page)
    assigned = []
    used_rows: set[int] = set()
    for index, number in enumerate(numbers):
        next_y = numbers[index + 1]["y"] if index + 1 < len(numbers) else number["y"] + 80
        row_index = next(
            (
                i
                for i, row in enumerate(rows)
                if i not in used_rows and number["y"] + 3 < min(item[1] for item in row) < next_y - 1
            ),
            None,
        )
        if row_index is None:
            continue
        used_rows.add(row_index)
        assigned.append({"number": int(number["text"]), "y": number["y"], "row": rows[row_index], "next_y": next_y})
    # A missing right-edge number still owns the unused four-cell row between its neighbours.
    if len(assigned) < len(rows):
        assigned.sort(key=lambda item: item["y"])
        used_rows = set()
        for item in assigned:
            for i, row in enumerate(rows):
                if row is item["row"] or (
                    abs(min(letter[1] for letter in row) - min(letter[1] for letter in item["row"])) < 1
                ):
                    used_rows.add(i)
        known = {item["number"] for item in assigned}
        unused = [(i, row) for i, row in enumerate(rows) if i not in used_rows]
        unused.sort(key=lambda pair: min(letter[1] for letter in pair[1]))
        for i, row in unused:
            row_y = min(letter[1] for letter in row)
            prev = max((item["number"] for item in assigned if item["y"] < row_y), default=0)
            nxt = min((item["number"] for item in assigned if item["y"] > row_y), default=max(key) + 1)
            gap = [n for n in range(prev + 1, nxt) if n in key and n not in known]
            if len(gap) != 1:
                continue
            assigned.append({"number": gap[0], "y": row_y - 16, "row": row, "next_y": row_y + 48})
            known.add(gap[0])
    if len(assigned) < len(rows):
        known = {item["number"] for item in assigned}
        unused_rows = [row for i, row in enumerate(rows) if i not in used_rows]
        unused_rows.sort(key=lambda row: min(item[1] for item in row))
        # Pair leftover rows with leftover numbers already found on the right edge
        # but rejected only because the letter window was tight.
        loose = []
        for word in page.get_text("words"):
            label = _number_token(word[4])
            if label and int(label) in key and word[0] > 560 and int(label) not in known:
                loose.append({"number": int(label), "y": word[1]})
        loose.sort(key=lambda item: item["y"])
        for row, number in zip(unused_rows, loose):
            assigned.append(
                {
                    "number": number["number"],
                    "y": number["y"],
                    "row": row,
                    "next_y": min(item[1] for item in row) + 48,
                }
            )
    assigned.sort(key=lambda item: item["y"])
    for index, item in enumerate(assigned):
        if index + 1 < len(assigned):
            item["next_y"] = assigned[index + 1]["y"]
        else:
            item["next_y"] = min(page.rect.height - 4, min(letter[1] for letter in item["row"]) + 56)
    return assigned


def extract_urdu_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    doc = pymupdf.open(pdf)
    maps = BIO.font_maps(doc)
    questions = []
    problems = []
    seen: set[int] = set()
    for page_index, page in enumerate(doc):
        runs = BIO.extract_runs(doc, page, maps)
        converted = _map_runs(page, runs, key)
        if not converted:
            continue
        latin_words = _latin_words(page)
        urdu = _urdu_runs(converted, latin_words)
        for item_q in _assign_questions(page, key):
            number = item_q["number"]
            if number not in key or number in seen:
                continue
            row = item_q["row"]
            letter_ys = sorted(letter[1] for letter in row)
            letter_y = letter_ys[len(letter_ys) // 2]
            next_y = item_q["next_y"]
            # Option wrap sits about 5.6pt above the letter baseline. Stem lines sit higher.
            stem_latin = [word for word in latin_words if item_q["y"] - 3 <= word["y"] < letter_y - 8.0]
            stem_urdu = [run for run in urdu if item_q["y"] - 2 <= run["y"] < letter_y - 8.0]
            stem = _polish(BIO.clean_urdu_stem(BIO.join_urdu_lines(stem_urdu) if not stem_latin else _lines(stem_urdu, stem_latin)).replace("?", "؟"))
            letters_ltr = sorted(row, key=lambda word: word[0])
            by_letter = {}
            option_bands = {}
            for col, letter in enumerate(letters_ltr):
                x0 = letters_ltr[col - 1][0] + 1.5 if col else 0
                x1 = letter[0] - 0.8
                # Nastaleeq option text sits on the letter baseline, sometimes a point above it.
                cell_urdu = [run for run in urdu if x0 <= run["x"] < x1 and letter_y - 7.0 <= run["y"] < next_y - 2.0]
                # A single Nastaleeq letter above the option baseline is a stem wrap, not option text.
                baseline = [run for run in cell_urdu if run["y"] >= letter_y - 2.2]
                if baseline:
                    cell_urdu = [
                        run
                        for run in cell_urdu
                        if run["y"] >= letter_y - 2.2 or len(re.sub(r"\s+", "", run["text"])) > 1
                    ]
                cell_latin = [
                    word for word in latin_words if x0 <= word["x"] < x1 and letter_y - 7.0 <= word["y"] < next_y - 2.0
                ]
                option_bands[letter[4]] = cell_latin
                urdu_letters = sum(1 for run in cell_urdu if re.search(r"[\u0600-\u06FF]", run["text"]))
                if urdu_letters >= 2:
                    text = _lines(cell_urdu, cell_latin) if cell_latin else BIO.join_urdu_option(cell_urdu)
                else:
                    text = _join_latin(cell_latin) or (BIO.join_urdu_option(cell_urdu) if cell_urdu else "")
                by_letter[letter[4]] = _polish(text)
            options_ur = [by_letter.get(letter, "") for letter in LETTERS]
            reasons = []
            if not stem or not re.search(r"[\u0600-\u06FF]", stem):
                reasons.append("empty stem")
            if len(options_ur) != 4 or any(not opt for opt in options_ur):
                reasons.append("incomplete urdu options")
            elif len(set(options_ur)) < 4:
                reasons.append("identical urdu options")
            if any(re.fullmatch(r"[\u0600-\u06FF]", opt) for opt in options_ur):
                reasons.append("lone urdu option")
            for formula in _page_formulas(stem_latin):
                if not _formula_present(formula, stem):
                    reasons.append("doubtful formula")
                    break
            for letter, option in zip(LETTERS, options_ur):
                for formula in _page_formulas(option_bands.get(letter, [])):
                    if not _formula_present(formula, option):
                        reasons.append("doubtful formula")
                        break
            if any(("→" in word["text"] or "⇌" in word["text"]) for word in stem_latin) and not any(
                arrow in stem for arrow in ("→", "⇌")
            ):
                reasons.append("doubtful arrow")
            if re.search(r"[A-Za-z][0-9]", stem) and not re.search(rf"[{SUBSCRIPT}{SUPERSCRIPT}]", stem):
                reasons.append("doubtful subscript")
            tail = re.split(r"[؟:]", stem)[-1].strip() if re.search(r"[؟:]", stem) else ""
            if (stem.startswith("؟") or stem.startswith(":")) or (tail and re.search(r"[\u0600-\u06FF]", tail)):
                reasons.append("doubtful urdu")
            if any(opt in stem for opt in options_ur if len(opt) >= 10):
                reasons.append("stem leaked options")
            blob = " ".join([stem, *options_ur])
            if "ایلیمس" in blob or "یلیمس" in blob or "آرگیک" in blob:
                reasons.append("doubtful urdu")
            if any(opt.startswith(("نٹ", "لٹ", "نت")) for opt in options_ur):
                reasons.append("doubtful urdu")
            if any(re.search(r"mol⁻¹\s*kJ|kJ\s*نٹ", opt) for opt in options_ur):
                reasons.append("doubtful formula")
            item = {
                "number": number,
                "stemEn": "",
                "stemUr": stem,
                "optionsEn": ["", "", "", ""],
                "optionsUr": options_ur,
                "answer": key[number],
                "page": page_index + 1,
                "valid": not reasons,
                "reasons": reasons,
            }
            reviewed = REVIEWED_DROPS.get((int(re.search(r"(\d+)", pdf.stem).group(1)), number))
            if reviewed and reviewed not in reasons:
                reasons.append(reviewed)
                item["reasons"] = reasons
                item["valid"] = False
            if reasons:
                problems.append(f"q{number}: {', '.join(reasons)}")
            questions.append(item)
            seen.add(number)
    for number in key:
        if number not in seen:
            questions.append(
                {
                    "number": number,
                    "stemEn": "",
                    "stemUr": "",
                    "optionsEn": ["", "", "", ""],
                    "optionsUr": ["", "", "", ""],
                    "answer": key[number],
                    "valid": False,
                    "reasons": ["missing question"],
                }
            )
            problems.append(f"q{number}: missing question")
    questions.sort(key=lambda item: item["number"])
    return {"engine": "biology-chemistry-tech", "questions": questions, "problems": problems, "expected": max(key)}


def extract_pdf(pdf: Path) -> dict:
    if pdf.name.lower() == "ch1.pdf":
        CHEM.answer_key = answer_key
        extracted = CHEM.extract_pdf(pdf)
        extracted["engine"] = "biology-chemistry-tech"
        return extracted
    return extract_urdu_pdf(pdf)


def bank_question(item: dict) -> dict:
    return {
        "number": item["number"],
        "stemEn": item.get("stemEn") or "",
        "stemUr": item.get("stemUr") or "",
        "optionsEn": item.get("optionsEn") or ["", "", "", ""],
        "optionsUr": item.get("optionsUr") or ["", "", "", ""],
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
                "pdf": f"Chemistry-Tech/{pdf.name}",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
        expected_total += extracted["expected"]
        dropped = extracted["expected"] - len(valid)
        print(f"ch{number}: {len(valid)}/{extracted['expected']} dropped {dropped}", file=sys.stderr)
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Chemistry-Tech)",
        "subject": "Chemistry-Tech",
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
