#!/usr/bin/env python3
"""Extract PTB Class 9 Computer Science MCQs with the Biology content-stream reader.

English is rebuilt from page spans so wrapped options, HTML tags, and
superscripts stay intact. Urdu is re-read from the same Nastaleeq runs Biology
decodes. Two-row option grids and Latin phrases painted in the Urdu font are
joined in visual order.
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
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/Computer")
BANK_PATH = ROOT / "src" / "db" / "data" / "computer-science-9-adnan.json"
CHAPTERS = (1, 3, 4, 5, 6, 7, 8, 9)
SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹"


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
PHY = _load("extract_physics_mcqs", "extract-physics-mcqs.py")


def answer_key(pdf: Path) -> dict[int, str]:
    return PHY.answer_key(pdf)


def _option_rows(letters: list[dict]) -> list[list[dict]]:
    ordered = sorted(letters, key=lambda run: (run["y"], run["x"]))
    rows: list[list[dict]] = []
    for letter in ordered:
        if rows and abs(letter["y"] - rows[-1][0]["y"]) <= 6:
            rows[-1].append(letter)
        else:
            rows.append([letter])
    return rows


def _row_bounds(row: list[dict]) -> list[tuple[float, float]]:
    ordered = sorted(row, key=lambda run: run["x"])
    bounds = []
    for index, letter in enumerate(ordered):
        x0 = letter["x"] - 10
        x1 = ordered[index + 1]["x"] - 6 if index + 1 < len(ordered) else 820
        bounds.append((x0, x1))
    return bounds


def _line_clusters(runs: list[dict], tol: float = 4.0) -> list[list[dict]]:
    ordered = sorted(runs, key=lambda run: (run["y"], run["x"]))
    lines: list[list[dict]] = []
    for run in ordered:
        if lines and abs(run["y"] - lines[-1][0]["y"]) <= tol:
            lines[-1].append(run)
        else:
            lines.append([run])
    return lines


def _latin_option(runs: list[dict]) -> str:
    """Join a Latin option painted in the Urdu font, left to right and top to bottom."""
    parts = []
    for line in _line_clusters(runs):
        text = "".join(run["text"].replace("\xa0", " ") for run in sorted(line, key=lambda run: run["x"]))
        parts.append(re.sub(r"\s+", " ", text).strip())
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


def attach_urdu_superscripts(text: str, runs: list[dict]) -> str:
    """Put raised Urdu-font digits back onto the base the page prints above."""
    bases = [
        run
        for run in runs
        if re.fullmatch(r"[0-9A-Za-z]", run["text"].strip())
    ]
    raised = []
    for run in runs:
        token = run["text"].strip()
        if not re.fullmatch(r"[0-9]+", token):
            continue
        host = next(
            (
                base
                for base in bases
                if base is not run
                and 2.5 <= base["y"] - run["y"] <= 8
                and -2 <= run["x"] - base["x"] <= 16
            ),
            None,
        )
        if host:
            raised.append((host, run))
    if not raised:
        return text
    grouped: dict[int, list[dict]] = {}
    hosts: dict[int, dict] = {}
    for host, run in raised:
        grouped.setdefault(id(host), []).append(run)
        hosts[id(host)] = host
    for host_id, marks in grouped.items():
        base = hosts[host_id]["text"].strip()
        mark = "".join(
            run["text"].strip() for run in sorted(marks, key=lambda run: run["x"])
        ).translate(str.maketrans("0123456789", SUPERSCRIPT))
        if mark and f"{base}{mark}" not in text and base in text:
            text = text.replace(base, f"{base}{mark}", 1)
    return text


def _mostly_latin(runs: list[dict]) -> bool:
    letters = [run for run in runs if run["text"].strip()]
    if not letters:
        return False
    return all(BIO.latinish(run["text"]) or run["text"].strip() in {"/", "\\"} for run in letters)


def _latin_piece(text: str) -> bool:
    stripped = text.strip()
    if not stripped:
        return True
    return BIO.latinish(stripped) or stripped in {"°", "º"}


def join_mixed_urdu_line(runs: list[dict]) -> str:
    """Read one Urdu line right to left, keeping embedded Latin phrases left to right."""
    ordered = sorted(runs, key=lambda run: run["x"])
    clusters: list[tuple[str, list[dict]]] = []
    for run in ordered:
        kind = "latin" if _latin_piece(run["text"]) and run["text"].strip() else "urdu"
        if not run["text"].strip() and clusters:
            clusters[-1][1].append(run)
            continue
        if clusters and clusters[-1][0] == kind:
            clusters[-1][1].append(run)
        else:
            clusters.append((kind, [run]))
    parts = []
    for kind, cluster in reversed(clusters):
        if kind == "latin":
            text = "".join(run["text"].replace("\xa0", " ") for run in sorted(cluster, key=lambda run: run["x"]))
        else:
            text = BIO.join_urdu(cluster)
        text = re.sub(r"\s+", " ", text).strip()
        if text:
            parts.append(text)
    return re.sub(r"\s+", " ", " ".join(parts)).strip()


def join_mixed_urdu_lines(runs: list[dict]) -> str:
    parts = [join_mixed_urdu_line(line) for line in _line_clusters(runs, 4.0)]
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


def _stem_leaked(stem: str, options: list[str], reference: str) -> bool:
    for option in options:
        token = option.strip()
        if len(token) < 5:
            continue
        if token in stem and token not in reference:
            return True
        prefix = token[:8]
        if len(token) >= 8 and prefix in stem and prefix not in reference:
            return True
    return False


def restore_quoted_urdu_letter(pdf: Path, number: int, stem: str) -> str:
    """Put back an Urdu letter the English font run dropped from a quoted stem."""
    if "''" not in stem and "' '" not in stem:
        return stem
    doc = pymupdf.open(pdf)
    for page in doc:
        spans = PHY.page_spans(page)
        anchors = [
            span
            for span in spans
            if span["text"].strip() == str(number) and span["x"] < 40 and "Bold" in span["font"]
        ]
        if not anchors:
            continue
        y = anchors[0]["y"]
        letters = [
            span["text"].strip()
            for span in spans
            if PHY._jameel(span)
            and y - 8 <= span["y"] <= y + 6
            and 70 <= span["x"] <= 160
            and re.fullmatch(r"[\u0600-\u06FF]", span["text"].strip())
        ]
        if len(letters) == 1:
            return stem.replace("''", f"'{letters[0]}'", 1).replace("' '", f"'{letters[0]}'", 1)
    return stem


def _urdu_letters(text: str) -> int:
    return len(re.findall(r"[\u0600-\u06FF]", text))


def _choose_urdu_stem(runs: list[dict]) -> str:
    """Keep the Nastaleeq join that restores letters without splicing a fragment back on."""
    previous = BIO.join_urdu_lines(runs)
    recovered = PHY._join_urdu_stem(runs)
    previous_junk = bool(re.search(r"[؟:۔]\s*[\u0600-\u06FF]{2,}$", previous))
    recovered_junk = bool(re.search(r"[؟:۔]\s*[\u0600-\u06FF]{2,}$", recovered) or re.search(r"[⁰¹²³⁴⁵⁶⁷⁸⁹]\d", recovered))
    chosen = recovered
    if recovered_junk and not previous_junk:
        chosen = previous
    elif _urdu_letters(recovered) < _urdu_letters(previous) and not previous_junk:
        chosen = previous
    # A trailing ٹیشنل after the stop is a dropped mark, not part of the sentence.
    chosen = re.sub(r"([؟:۔])\s*ٹیشنل$", r"\1", chosen)
    chosen = chosen.replace("ناپتیٹنٹن", "ناپتی").replace("ناپتینٹ", "ناپتی")
    chosen = chosen.replace("جڑےتتت", "جڑے").replace("جڑےتت", "جڑے")
    return chosen


def rebuild_urdu(pdf: Path) -> dict[int, dict]:
    doc = pymupdf.open(pdf)
    maps = BIO.font_maps(doc)
    rebuilt: dict[int, dict] = {}
    for page in doc:
        runs = BIO.extract_runs(doc, page, maps)
        latin = [run for run in runs if not run["urdu"]]
        starts = BIO.question_starts(BIO.latin_lines(latin))
        urdu = [run for run in runs if run["urdu"]]
        for index, start in enumerate(starts):
            number = start["n"]
            next_y = starts[index + 1]["y"] if index + 1 < len(starts) else start["y"] + 96
            letters = [
                run
                for run in latin
                if run["text"] in LETTERS
                and run["font"] == "F16"
                and start["y"] + 6 < run["y"] < next_y - 1
                and run["x"] < 640
            ]
            picked = []
            for letter in LETTERS:
                match = next(
                    (run for run in sorted(letters, key=lambda item: (item["y"], item["x"])) if run["text"] == letter and run not in picked),
                    None,
                )
                if match:
                    picked.append(match)
            if len(picked) != 4:
                continue
            rows = _option_rows(picked)
            first_letter_y = min(run["y"] for run in picked)
            option_limit = next_y - 0.25
            stem_runs = [
                run
                for run in urdu
                if start["y"] - 4 <= run["y"] < first_letter_y - 1 and run["x"] > 280
            ]
            stem_runs.extend(
                run
                for run in latin
                if run["text"].strip() in {"°", "º"}
                and start["y"] - 4 <= run["y"] < first_letter_y - 1
                and run["x"] > 280
            )
            stem = BIO.clean_urdu_stem(_choose_urdu_stem(stem_runs)).replace("?", "؟")
            stem = attach_urdu_superscripts(stem, stem_runs)
            stem = re.sub(r"([:؟۔])\s*[\u0600-\u06FF]{1,3}$", r"\1", stem).strip()
            options = [""] * 4
            for row_index, row in enumerate(rows):
                row_y = min(run["y"] for run in row)
                next_row_y = min(run["y"] for run in rows[row_index + 1]) if row_index + 1 < len(rows) else option_limit
                ordered = sorted(row, key=lambda run: run["x"])
                bounds = _row_bounds(ordered)
                for col, letter in enumerate(ordered):
                    slot = LETTERS.index(letter["text"].strip())
                    x0, x1 = bounds[col]
                    cell = [
                        run
                        for run in urdu
                        if x0 <= run["x"] < x1 and row_y + 0.6 <= run["y"] < next_row_y - 0.4
                    ]
                    if _mostly_latin(cell):
                        text = attach_urdu_superscripts(_latin_option(cell), cell)
                    else:
                        text = BIO.repair_wrapped_urdu(BIO.join_urdu(cell))
                        text = text.replace("کمپیو تھنکنگ", "کمپیوٹیشنل تھنکنگ").replace("کمپیو پیچیدگی", "کمپیوٹیشنل پیچیدگی")
                        text = attach_urdu_superscripts(text, cell)
                    options[slot] = text
            rebuilt[number] = {"stemUr": stem, "optionsUr": options}
    return rebuilt


def _flat_power(text: str) -> str:
    table = str.maketrans(SUPERSCRIPT, "0123456789")
    return re.sub(r"\s+", "", text.translate(table))


def _needs_formula(english: str, urdu: str) -> bool:
    if not english:
        return False
    if not urdu:
        return True
    if re.search(rf"[{SUPERSCRIPT}]", english) and not re.search(rf"[{SUPERSCRIPT}]", urdu):
        return _flat_power(english) == _flat_power(urdu) or not re.search(r"[\u0600-\u06FF]", urdu)
    if re.fullmatch(r"[\d\s,./+\-−×=()nN%<>{}\[\]O]+", english) and not re.search(r"[\u0600-\u06FF]", urdu):
        return _flat_power(english) != _flat_power(urdu)
    return False


def _clean_option(text: str) -> str:
    text = str(text).replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    text = text.replace("( )", "( )").replace("< >", "< >")
    text = text.replace("² )", "²)").replace("³ )", "³)")
    if text in {"/ /", "/"}:
        return "/ /"
    return text


def drop_foreign_digits(english: str, urdu: str) -> str:
    """Drop a neighbouring superscript that landed on an Urdu option with no digits of its own."""
    if re.search(r"\d", english) or not re.search(r"[\u0600-\u06FF]", urdu):
        return urdu
    urdu = re.sub(r"^\d{2,}\s*", "", urdu)
    urdu = re.sub(r"\s+\d{2,}$", "", urdu)
    return urdu.strip()


def trim_leaked_stem(stem: str, options: list[str]) -> str:
    """Cut option text that the English rebuild appended after the question."""
    for sep in (":", "?"):
        if sep not in stem:
            continue
        head, tail = stem.split(sep, 1)
        if not tail.strip():
            continue
        leaked = False
        for option in options:
            token = option.strip()
            if len(token) < 4:
                continue
            if token in tail or (len(token) >= 8 and token[:10] in tail):
                leaked = True
                break
        if leaked:
            return f"{head}{sep}".strip()
    return stem


def repair_urdu_latin(stem_en: str, stem_ur: str) -> str:
    """Restore Latin phrases the Urdu stream reversed, using the English stem as the page order."""
    for phrase in re.findall(r"[A-Za-z][A-Za-z0-9]*\s*[><=]\s*[A-Za-z0-9]+(?:\s*[><=]\s*[A-Za-z0-9]+)?", stem_en):
        parts = re.split(r"\s*([><=])\s*", phrase)
        if len(parts) >= 3:
            reversed_phrase = f"{parts[2]} {parts[1]} {parts[0]}"
            if reversed_phrase in stem_ur and phrase not in stem_ur:
                stem_ur = stem_ur.replace(reversed_phrase, phrase)
    quotes = re.findall(r'"([^"]+)"', stem_en)
    if len(quotes) >= 2 and all(f'"{item}"' in stem_ur for item in quotes):
        positions = [stem_ur.find(f'"{item}"') for item in quotes]
        if positions != sorted(positions):
            ordered = sorted(zip(positions, quotes))
            for (_, current), wanted in zip(ordered, quotes):
                stem_ur = stem_ur.replace(f'"{current}"', f'"__{wanted}__"', 1)
            stem_ur = stem_ur.replace('"__', '"').replace('__"', '"')
    quoted = re.search(r"'([A-Za-z0-9])'\s*(\([^)]+\))", stem_en)
    if quoted:
        letter, code = quoted.group(1), quoted.group(2)
        scrambled = [
            f"{letter}' {code}'",
            f"){code[1:-1]}(' {letter}'",
            f"{code} {letter}",
        ]
        target = f"'{letter}' {code}"
        if target not in stem_ur:
            for item in scrambled:
                if item in stem_ur:
                    stem_ur = stem_ur.replace(item, target)
                    break
    return stem_ur


def repair_known(pdf_name: str, number: int, item: dict) -> None:
    """Restore letters the page paints and the text layer drops or swaps."""
    if pdf_name == "ch5.pdf" and number == 47:
        item["stemUr"] = item["stemUr"].replace("جناب سے", "جانب سے")
    if pdf_name == "ch7.pdf" and number == 72 and item["optionsUr"]:
        item["optionsUr"][0] = item["optionsUr"][0].replace("خیص", "تشخیص")


def merge_english(biology: dict, physics: dict | None) -> tuple[str, list[str], list[list[dict]]]:
    stem = biology.get("stemEn") or ""
    options = list(biology.get("optionsEn") or ["", "", "", ""])
    cells: list[list[dict]] = [[] for _ in range(4)]
    if not physics:
        return stem, options, cells
    cells = physics.get("cells") or cells
    phy_stem = physics.get("stemEn") or ""
    phy_options = list(physics.get("optionsEn") or [])
    phy_norm = re.sub(r"\s+", " ", phy_stem).strip()
    stem_norm = re.sub(r"\s+", " ", stem).strip()
    if phy_norm and stem_norm.startswith(phy_norm) and len(stem_norm) > len(phy_norm) + 2:
        stem = phy_stem
    elif phy_stem and _stem_leaked(stem, phy_options or options, phy_stem):
        stem = phy_stem
    elif phy_stem and stem.count('"') > phy_stem.count('"') and len(phy_stem) + 4 < len(stem):
        stem = phy_stem
    elif phy_stem and (
        not stem
        or (re.search(rf"[{SUPERSCRIPT}]", phy_stem) and not re.search(rf"[{SUPERSCRIPT}]", stem))
        or len(phy_stem) > len(stem) + 8
    ):
        stem = phy_stem
    if len(phy_options) == 4:
        merged = []
        for bio_opt, phy_opt in zip(options, phy_options):
            bio_opt = _clean_option(bio_opt)
            phy_opt = _clean_option(phy_opt)
            if phy_opt and (
                not bio_opt
                or (re.search(rf"[{SUPERSCRIPT}]", phy_opt) and not re.search(rf"[{SUPERSCRIPT}]", bio_opt))
                or (len(bio_opt) < 3 and len(phy_opt) > len(bio_opt))
            ):
                merged.append(phy_opt)
            else:
                merged.append(bio_opt or phy_opt)
        # A wrapped option that lost its first line is shorter than the rebuilt line.
        if any(not opt for opt in merged) or len(set(merged)) < 4:
            if all(phy_options) and len(set(_clean_option(opt) for opt in phy_options)) == 4:
                merged = [_clean_option(opt) for opt in phy_options]
        options = merged
    return stem, [_clean_option(opt) for opt in options], cells


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)
    BIO.answer_key = lambda _path, _expected: key
    chapter = BIO.extract_chapter(0, pdf=pdf, expected=expected)
    physics = PHY.rebuild_english(pdf)
    urdu = rebuild_urdu(pdf)
    questions = []
    problems = []
    for item in chapter["questions"]:
        number = item["number"]
        if number not in key:
            continue
        stem, options, cells = merge_english(item, physics.get(number))
        item["stemEn"] = trim_leaked_stem(stem, options)
        item["optionsEn"] = options
        rebuilt = urdu.get(number)
        if rebuilt and rebuilt["stemUr"]:
            item["stemUr"] = rebuilt["stemUr"]
        if rebuilt and any(rebuilt["optionsUr"]):
            merged_ur = []
            for index, english in enumerate(item["optionsEn"]):
                urdu_opt = _clean_option(rebuilt["optionsUr"][index] if index < len(rebuilt["optionsUr"]) else "")
                if _needs_formula(english, urdu_opt):
                    urdu_opt = english
                merged_ur.append(drop_foreign_digits(english, urdu_opt or english))
            item["optionsUr"] = merged_ur
        else:
            item["optionsUr"] = list(item["optionsEn"])
        item["optionsEn"] = [_clean_option(opt) for opt in item["optionsEn"]]
        item["optionsUr"] = [_clean_option(opt) for opt in item["optionsUr"]]
        item["stemUr"] = repair_urdu_latin(item["stemEn"], re.sub(r"\s+", " ", item["stemUr"]).strip())
        item["stemUr"] = PHY.repair_reversed_powers(item["stemUr"], item["stemEn"])
        item["stemUr"] = PHY.restore_urdu_numbers(item["stemUr"], item["stemEn"])
        item["optionsUr"] = [
            PHY.restore_urdu_numbers(PHY.repair_reversed_powers(urdu_opt, english_opt), english_opt)
            for urdu_opt, english_opt in zip(item["optionsUr"], item["optionsEn"])
        ]
        item["stemEn"] = restore_quoted_urdu_letter(pdf, number, item["stemEn"])
        if "°" in item["stemEn"] and "°" not in item["stemUr"]:
            item["stemUr"] = re.sub(r"C(\d+)", r"C°\1", item["stemUr"])
            item["stemUr"] = re.sub(r"(\d+)C(?![\w°])", r"\1°C", item["stemUr"])
        repair_known(pdf.name, number, item)
        reasons = []
        options_en = [str(opt).strip() for opt in item["optionsEn"]]
        options_ur = [str(opt).strip() for opt in item["optionsUr"]]
        if not item["stemEn"].strip() or not item["stemUr"].strip():
            reasons.append("empty stem")
        if "''" in item["stemEn"] or "' '" in item["stemEn"]:
            reasons.append("missing quoted letter")
        if PHY.stem_leaks_option(item["stemEn"], options_en):
            reasons.append("stem leaked options")
        if PHY.unrecoverable_flat_power(item["stemEn"], options_en) or PHY.unrecoverable_flat_power(item["stemUr"], options_ur):
            reasons.append("lost superscript")
        if any(
            re.search(r"(?<![\d.])10[1-9]\d{0,2}(?!\d)", text) and not re.search(rf"[{SUPERSCRIPT}]", text)
            and re.search(r"10[1-9]\d{0,2}\s*(?:J|m|kg|s|N|Pa|W)\b", text)
            for text in [item["stemEn"], item["stemUr"], *options_en, *options_ur]
        ):
            reasons.append("lost superscript")
        if len(options_en) != 4 or any(not opt for opt in options_en):
            reasons.append("incomplete options")
        elif len(set(options_en)) < 4:
            reasons.append("identical options")
        if len(options_ur) != 4 or any(not opt for opt in options_ur):
            reasons.append("incomplete urdu options")
        elif len(set(options_ur)) < 4:
            reasons.append("identical urdu options")
        if physics.get(number) and PHY.lost_superscript(cells, options_en):
            reasons.append("lost superscript")
        if re.search(rf"[{SUPERSCRIPT}]", item["stemEn"]) and not re.search(rf"[{SUPERSCRIPT}]", item["stemUr"]):
            reasons.append("lost superscript")
        if any(
            re.search(rf"[{SUPERSCRIPT}]", english) and not re.search(rf"[{SUPERSCRIPT}]", urdu_opt) and _flat_power(english) == _flat_power(urdu_opt)
            for english, urdu_opt in zip(options_en, options_ur)
        ):
            reasons.append("lost superscript")
        item["answer"] = key[number]
        if item["answer"] not in LETTERS:
            reasons.append("missing answer")
        item["valid"] = not reasons
        item["reasons"] = reasons
        if reasons:
            problems.append(f"q{number}: {', '.join(reasons)}")
        questions.append(item)
    return {
        "engine": "biology-computer-science",
        "questions": questions,
        "problems": problems,
        "expected": expected,
    }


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
    for number in CHAPTERS:
        pdf = pdf_dir / f"ch{number}.pdf"
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": f"chapter-{number}",
                "pdf": f"Computer/ch{number}.pdf",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Computer)",
        "subject": "Computer Science",
        "grade": "9",
        "curriculum": "ptb",
        "total": total,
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
        json.dump({"total": bank["total"], "path": str(out_path)}, sys.stdout, ensure_ascii=False)
        sys.stdout.write("\n")
        return
    pdf = Path(sys.argv[1])
    json.dump(extract_pdf(pdf), sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
