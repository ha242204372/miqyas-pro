#!/usr/bin/env python3
"""Extract PTB Class 9 Mathematics MCQs with the Biology content-stream reader.

English and Urdu formulas are rebuilt from page spans so stacked fractions,
radicals, superscripts, and minus signs stay attached. Urdu stems use the
Physics Nastaleeq join so low marks stay on their own line.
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
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/maths")
BANK_PATH = ROOT / "src" / "db" / "data" / "mathematics-9-adnan.json"
CHAPTERS = {
    1: "real-numbers",
    2: "logarithms",
    3: "sets-and-functions",
    4: "factorization-and-algebraic-manipulation",
    5: "linear-equations-and-inequalities",
    6: "trigonometry",
    7: "coordinate-geometry",
    9: "similar-figures",
    10: "graphs-of-functions",
    11: "loci-and-construction",
    12: "information-handling",
    13: "probability",
}
SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹"


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
PHY = _load("extract_physics_mcqs", "extract-physics-mcqs.py")

_EXTRACT_RUNS = BIO.extract_runs


def _math_runs(doc, page, maps):
    """Some Mathematics papers paint question numbers and option letters in F17."""
    runs = _EXTRACT_RUNS(doc, page, maps)
    for run in runs:
        if run["font"] in {"F17", "F18"}:
            run["font"] = "F16"
    return runs


BIO.extract_runs = _math_runs
PHY.BIO.extract_runs = _math_runs

_QUESTION_STARTS = BIO.question_starts


def _math_question_starts(lines: list[dict]) -> list[dict]:
    """Accept a question number when a stray digit was glued onto the left copy."""
    starts = _QUESTION_STARTS(lines)
    seen = {item["n"] for item in starts}
    for line in lines:
        left = BIO.joined_number(line["runs"], "left")
        right = BIO.joined_number(line["runs"], "right")
        if not right or not str(right).isdigit():
            continue
        value = int(right)
        if value in seen or not (1 <= value <= 100):
            continue
        if left and str(left) != str(right):
            starts.append({"n": value, "y": line["y"], "line": line})
            seen.add(value)
    starts.sort(key=lambda item: (item["y"], item["n"]))
    return starts


BIO.question_starts = _math_question_starts
PHY.BIO.question_starts = _math_question_starts


def pdf_path(pdf_dir: Path, chapter: int) -> Path:
    lower = pdf_dir / f"ch{chapter}.pdf"
    if lower.exists():
        return lower
    return pdf_dir / f"Ch{chapter}.pdf"


def answer_key(pdf: Path) -> dict[int, str]:
    text = "\n".join(page.get_text() for page in pymupdf.open(pdf))
    found: dict[int, str] = {}
    for number, letter in re.findall(r"(?m)^\s*(\d{1,3})\s+([A-D])\s*$", text):
        value = int(number)
        if 1 <= value <= 100:
            found[value] = letter
    if not found:
        raise SystemExit(f"{pdf.name}: answer key was not found")
    expected = max(found)
    missing = [n for n in range(1, expected + 1) if n not in found]
    if missing:
        raise SystemExit(f"{pdf.name}: answer key missing {missing[:12]}")
    return {n: found[n] for n in range(1, expected + 1)}


def page_spans(page: pymupdf.Page) -> list[dict]:
    spans = []
    for block in page.get_text("dict").get("blocks", []):
        for line in block.get("lines", []):
            for span in line.get("spans", []):
                text = (span.get("text") or "").replace("\xa0", " ")
                if not text.strip():
                    continue
                box = span["bbox"]
                spans.append(
                    {
                        "text": text,
                        "x": box[0],
                        "x1": box[2],
                        "y": box[1],
                        "y1": box[3],
                        "size": span.get("size") or 0,
                    }
                )
    return spans


def _formula_token(text: str) -> bool:
    stripped = text.strip()
    return bool(re.fullmatch(r"[√\d./+\-−×÷=<>≤≥()a-zA-Z]+", stripped)) and bool(
        re.search(r"[\d√+\-−×÷=<>]", stripped)
    )


def join_math(spans: list[dict], rtl: bool = False) -> str:
    """Join a formula band, writing a stacked pair as numerator/denominator."""
    items = [dict(span) for span in spans if span["text"].strip()]
    if not items:
        return ""
    used: set[int] = set()
    pieces: list[tuple[float, str]] = []
    ordered = sorted(items, key=lambda span: (span["x"], span["y"]))
    for index, span in enumerate(ordered):
        if index in used:
            continue
        below = [
            other
            for other_index, other in enumerate(ordered)
            if other_index not in used
            and other_index != index
            and 4.0 <= other["y"] - span["y"] <= 14.0
            and abs(((other["x"] + other["x1"]) / 2) - ((span["x"] + span["x1"]) / 2)) <= 8
            and re.search(r"[\d√a-zA-Z]", span["text"])
            and re.search(r"[\d√a-zA-Z]", other["text"])
        ]
        if below and span["size"] <= 9.2:
            partner = min(below, key=lambda other: other["y"])
            used.add(index)
            used.add(ordered.index(partner))
            numerator = span["text"].strip()
            denominator = partner["text"].strip()
            pieces.append((span["x"], f"{numerator}/{denominator}"))
            continue
        pieces.append((span["x"], span["text"]))
        used.add(index)
    pieces.sort(key=lambda item: item[0], reverse=rtl)
    text = "".join(piece for _, piece in pieces)
    text = text.replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    text = text.replace("−", "−").replace("–", "−")
    return text


def question_bands(page: pymupdf.Page) -> list[dict]:
    spans = page_spans(page)
    starts = []
    for span in spans:
        if span["x"] < 24 and re.fullmatch(r"\d{1,3}", span["text"].strip()) and span["size"] >= 9:
            starts.append(span)
    starts.sort(key=lambda span: span["y"])
    bands = []
    for index, start in enumerate(starts):
        number = int(start["text"].strip())
        y1 = starts[index + 1]["y"] - 1 if index + 1 < len(starts) else start["y"] + 78
        bands.append({"number": number, "y0": start["y"] - 4, "y1": y1, "spans": spans})
    return bands


_SPAN_CACHE: dict[str, list[dict]] = {}


def _pdf_bands(pdf: Path) -> list[dict]:
    key = str(pdf)
    if key not in _SPAN_CACHE:
        bands = []
        doc = pymupdf.open(pdf)
        for page in doc:
            bands.extend(question_bands(page))
        _SPAN_CACHE[key] = bands
    return _SPAN_CACHE[key]


def _question_spans(pdf: Path, number: int) -> list[dict]:
    for band in _pdf_bands(pdf):
        if band["number"] == number:
            return [span for span in band["spans"] if band["y0"] <= span["y"] < band["y1"]]
    return []


def _option_spans(pdf: Path, number: int, index: int) -> list[dict]:
    spans = _question_spans(pdf, number)
    letters = [span for span in spans if span["text"].strip() in LETTERS and span["size"] >= 8]
    if len(letters) < 4:
        return []
    ordered = sorted(letters, key=lambda span: span["x"])[:4]
    letter = ordered[index]
    x0 = letter["x"]
    x1 = ordered[index + 1]["x"] - 2 if index + 1 < len(ordered) else 590
    letter_y = min(span["y"] for span in ordered)
    return [span for span in spans if x0 <= span["x"] < x1 and span["y"] >= letter_y - 2]


def rebuild_formulas(pdf: Path) -> dict[int, dict]:
    doc = pymupdf.open(pdf)
    rebuilt: dict[int, dict] = {}
    for page in doc:
        for band in question_bands(page):
            spans = [span for span in band["spans"] if band["y0"] <= span["y"] < band["y1"]]
            letters = [
                span
                for span in spans
                if span["text"].strip() in LETTERS and span["x"] < 40 and span["y"] > band["y0"] + 8
            ]
            if len(letters) < 4:
                # Options may sit in four columns, with letters not at the left margin.
                letters = [span for span in spans if span["text"].strip() in LETTERS and span["size"] >= 8.5]
            if len(letters) < 4:
                continue
            letter_y = min(span["y"] for span in letters)
            english_stem = [
                span
                for span in spans
                if span["x"] >= 24 and span["x"] < 310 and band["y0"] <= span["y"] < letter_y - 2
            ]
            urdu_stem = [
                span
                for span in spans
                if span["x"] >= 310 and band["y0"] <= span["y"] < letter_y - 1 and not re.fullmatch(r"\d{1,3}", span["text"].strip())
            ]
            option_spans = [span for span in spans if span["y"] >= letter_y - 1]
            columns = []
            letter_spans = sorted(
                [span for span in letters if span["text"].strip() in LETTERS],
                key=lambda span: span["x"],
            )[:4]
            xs = [span["x"] for span in letter_spans]
            for index, letter in enumerate(letter_spans):
                x0 = letter["x"] + 8
                x1 = xs[index + 1] - 4 if index + 1 < len(xs) else 590
                cell = [span for span in option_spans if x0 <= span["x"] < x1 and span["text"].strip() not in LETTERS]
                english = [span for span in cell if span["x"] < (x0 + x1) / 2 + 20 and not re.search(r"[\u0600-\u06FF]", span["text"])]
                urdu = [span for span in cell if re.search(r"[\u0600-\u06FF√\d]", span["text"])]
                columns.append({"en": join_math(english or cell), "ur": join_math(urdu, rtl=True)})
            rebuilt[band["number"]] = {
                "stemEn": join_math(english_stem),
                "stemUr": join_math(urdu_stem, rtl=True),
                "optionsEn": [item["en"] for item in columns],
                "optionsUr": [item["ur"] for item in columns],
            }
    return rebuilt


def _has_fraction(text: str) -> bool:
    return bool(re.search(r"\d\s*/\s*\d|√", text))


def _flat_digits(text: str) -> str:
    table = str.maketrans(SUPERSCRIPT + "−", "0123456789-")
    return re.sub(r"\D", "", text.translate(table))


def stacked_fractions(spans: list[dict]) -> list[tuple[str, str]]:
    pairs = []
    ordered = sorted(spans, key=lambda span: (span["y"], span["x"]))
    for span in ordered:
        if not re.fullmatch(r"[\d√×xX+\-−().]+", span["text"].strip()):
            continue
        below = [
            other
            for other in ordered
            if other is not span
            and 4.0 <= other["y"] - span["y"] <= 14.0
            and abs(((other["x"] + other["x1"]) / 2) - ((span["x"] + span["x1"]) / 2)) <= 8
            and re.fullmatch(r"[\d√×xX+\-−().]+", other["text"].strip())
        ]
        if not below:
            continue
        partner = min(below, key=lambda other: other["y"])
        pairs.append((span["text"].strip(), partner["text"].strip()))
    return pairs


def repair_stacked(text: str, pairs: list[tuple[str, str]]) -> str:
    """Put a stacked numerator and denominator back as a slash fraction."""
    for numerator, denominator in pairs:
        fraction = f"{numerator}/{denominator}"
        if fraction in text:
            continue
        compact = re.sub(r"\s+", "", numerator + denominator)
        super_map = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
        sub_map = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
        candidates = [
            numerator + denominator,
            numerator.translate(super_map) + denominator,
            numerator + denominator.translate(sub_map),
            numerator.translate(super_map) + denominator.translate(sub_map),
            compact,
        ]
        for candidate in candidates:
            if candidate and candidate in text:
                text = text.replace(candidate, fraction, 1)
                break
    return text


def restore_minus(text: str, english: str) -> str:
    if "−" not in english and not re.search(r"(^|\s)-\d", english):
        return text
    if "−" in text or re.search(r"(^|\s)-\d", text):
        return text
    match = re.search(r"−\s*(\d+)", english)
    if match and re.search(rf"(?<!\d){match.group(1)}(?!\d)", text):
        return re.sub(rf"(?<!\d){match.group(1)}(?!\d)", f"−{match.group(1)}", text, count=1)
    return text


def restore_radicals(text: str, spans: list[dict]) -> str:
    radical = "".join(span["text"].strip() for span in sorted(spans, key=lambda span: (span["y"], span["x"])) if "√" in span["text"] or span["text"].strip() in {"√"})
    if "√" in text or "√" not in radical:
        return text
    digits = re.findall(r"\d+", radical)
    if digits and all(digit in text for digit in digits):
        # Keep the painted radical expression when the prose join dropped the signs.
        expression = join_math([span for span in spans if re.search(r"[√\d×]", span["text"])])
        if "√" in expression:
            return expression if not re.search(r"[\u0600-\u06FF]{3,}", text) else text
    return text


def _formula_only(text: str) -> bool:
    return bool(re.search(r"\d", text)) and not re.search(r"[A-Za-z]{3,}|[\u0600-\u06FF]", text)


def restore_urdu_formula(urdu: str, english: str) -> str:
    """Put a lost radical, fraction, or inequality back when the Urdu line dropped it."""
    text = urdu
    comparison = re.search(r"(\d+)\s*([<>])\s*(\d+)", english)
    if comparison:
        left, sign, right = comparison.groups()
        flipped = ">" if sign == "<" else "<"
        text = re.sub(rf"{left}\s*{re.escape(flipped)}\s*{right}", f"{left} {sign} {right}", text)
        text = re.sub(rf"{right}\s*{re.escape(flipped)}\s*{left}", f"{left} {sign} {right}", text)
    if "√" in english and "√" not in text:
        formula = re.search(r"√[^ ]+", english)
        if formula:
            digits = re.sub(r"\D", "", formula.group(0))
            if digits and digits in re.sub(r"\D", "", text):
                text = text.replace(digits, formula.group(0), 1)
                text = text.replace(formula.group(0) + " " + digits, formula.group(0), 1)
                text = text.replace(digits, "", 1)
            elif re.search(r"[\u0600-\u06FF]", text):
                text = f"{formula.group(0)} {text}".strip()
    fraction = re.search(r"\d+\s*/\s*\d+", english)
    if fraction and not re.search(r"\d+\s*/\s*\d+", text):
        compact = fraction.group(0).replace(" ", "").replace("/", "")
        if compact and compact in re.sub(r"\s+", "", text):
            text = text.replace(compact, fraction.group(0).replace(" ", ""), 1)
    return text


def lost_math(english: str, urdu: str) -> bool:
    if "√" in english and "√" not in urdu:
        return True
    if re.search(r"\d/\d", english) and not re.search(r"\d/\d", urdu) and not re.search(r"[\u0600-\u06FF]{3,}", urdu):
        return True
    if "−" in english and "−" not in urdu and "-" not in urdu and re.search(r"\d", urdu):
        return True
    if re.search(r"[<>]", english) and not re.search(r"[<>]", urdu) and re.search(r"\d", english):
        # Inequality direction must survive on the Urdu side when the stem is numeric.
        if re.search(r"\d\s*[<>]\s*\d", english) and not re.search(r"\d\s*[<>]\s*\d", urdu):
            return True
    return False


def extract_pdf(pdf: Path) -> dict:
    key = answer_key(pdf)
    expected = max(key)

    class _AnswerMap(dict):
        def __missing__(self, number: int) -> str:
            return "?"

    BIO.answer_key = lambda _path, _expected: _AnswerMap(key)
    PHY.answer_key = lambda _path: key
    chapter = BIO.extract_chapter(0, pdf=pdf, expected=expected)
    english = PHY.rebuild_english(pdf)
    urdu = PHY.rebuild_urdu(pdf)
    formulas = rebuild_formulas(pdf)
    questions = []
    problems = []
    for item in chapter["questions"]:
        number = item["number"]
        if number not in key:
            continue
        rebuilt = english.get(number)
        if rebuilt and rebuilt.get("stemEn"):
            item["stemEn"] = rebuilt["stemEn"]
        if rebuilt and all(rebuilt.get("optionsEn") or []):
            item["optionsEn"] = rebuilt["optionsEn"]
        rebuilt_urdu = urdu.get(number)
        if rebuilt_urdu and rebuilt_urdu.get("stemUr"):
            item["stemUr"] = rebuilt_urdu["stemUr"]
        if rebuilt_urdu and any(rebuilt_urdu.get("optionsUr") or []):
            item["optionsUr"] = rebuilt_urdu["optionsUr"]
        formula = formulas.get(number) or {}
        stem_pairs = stacked_fractions(
            [span for span in _question_spans(pdf, number) if span["x"] < 320]
        )
        item["stemEn"] = repair_stacked(item["stemEn"], stem_pairs)
        item["stemUr"] = repair_stacked(item["stemUr"], stacked_fractions(_question_spans(pdf, number)))
        item["stemUr"] = restore_minus(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_urdu_formula(item["stemUr"], item["stemEn"])
        formula = re.search(r"√\S+", item["stemEn"])
        if formula:
            digits = re.sub(r"\D", "", formula.group(0))
            if digits and formula.group(0) in item["stemUr"]:
                rest = item["stemUr"].replace(formula.group(0), " ")
                for token in re.findall(r"\d+", rest):
                    cursor = 0
                    matched = True
                    for char in token:
                        cursor = digits.find(char, cursor)
                        if cursor < 0:
                            matched = False
                            break
                        cursor += 1
                    if matched:
                        item["stemUr"] = item["stemUr"].replace(token, "", 1)
                item["stemUr"] = re.sub(r"\s+", " ", item["stemUr"]).strip()
        options_en = list(item["optionsEn"])
        options_ur = list(item["optionsUr"])
        for index in range(min(4, len(options_en))):
            pairs = stacked_fractions(_option_spans(pdf, number, index))
            options_en[index] = repair_stacked(options_en[index], pairs)
            if index < len(options_ur):
                options_ur[index] = repair_stacked(options_ur[index], pairs)
                options_ur[index] = restore_minus(options_ur[index], options_en[index])
                options_ur[index] = restore_urdu_formula(options_ur[index], options_en[index])
                if "√" in options_en[index] and "√" not in options_ur[index]:
                    formula_bits = re.findall(r"\d*√\d*", options_en[index])
                    urdu_digits = re.sub(r"\D", "", options_ur[index])
                    english_digits = re.sub(r"\D", "", options_en[index])
                    if formula_bits and urdu_digits == english_digits:
                        rebuilt = options_ur[index]
                        for bit in formula_bits:
                            digits = re.sub(r"\D", "", bit)
                            if digits and digits in rebuilt:
                                rebuilt = rebuilt.replace(digits, bit, 1)
                        options_ur[index] = rebuilt
                    elif not re.search(r"[\u0600-\u06FF]", options_ur[index]):
                        options_ur[index] = options_en[index]
                if _formula_only(options_en[index]) and (
                    not options_ur[index].strip()
                    or lost_math(options_en[index], options_ur[index])
                    or not re.search(r"[\u0600-\u06FF]", options_ur[index])
                ):
                    options_ur[index] = options_en[index]
        item["optionsEn"] = [PHY.tidy_formula(opt) for opt in options_en]
        item["optionsUr"] = [PHY.tidy_formula(opt) if opt else options_en[i] for i, opt in enumerate(options_ur)]
        item["stemEn"] = PHY.tidy_formula(item["stemEn"])
        item["stemUr"] = PHY.repair_urdu_formula(item["stemUr"], item["stemEn"])
        item["stemUr"] = PHY.restore_urdu_numbers(item["stemUr"], item["stemEn"])
        item["stemUr"] = PHY.repair_reversed_powers(item["stemUr"], item["stemEn"])
        pretty = re.search(r"10[⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+", item["stemEn"])
        if pretty and pretty.group(0) not in item["stemUr"]:
            item["stemUr"] = re.sub(r"(?<!\d)10\d+(?!\d)", pretty.group(0), item["stemUr"], count=1)
            item["stemUr"] = re.sub(r"(?<!\d)\d+01(?!\d)", pretty.group(0), item["stemUr"], count=1)
        item["optionsUr"] = [
            PHY.repair_reversed_powers(urdu_opt, english_opt)
            for urdu_opt, english_opt in zip(item["optionsUr"], item["optionsEn"])
        ]
        item["answer"] = key[number]
        reasons = []
        if not item["stemEn"].strip() or not item["stemUr"].strip():
            reasons.append("empty stem")
        if len(item["optionsEn"]) != 4 or any(not str(opt).strip() for opt in item["optionsEn"]):
            reasons.append("incomplete options")
        elif len(set(opt.strip() for opt in item["optionsEn"])) < 4:
            reasons.append("identical options")
        if len(item["optionsUr"]) != 4 or any(not str(opt).strip() for opt in item["optionsUr"]):
            reasons.append("incomplete urdu options")
        elif len(set(opt.strip() for opt in item["optionsUr"])) < 4:
            reasons.append("identical urdu options")
        if lost_math(item["stemEn"], item["stemUr"]):
            # A prose Urdu stem may name the operation in words. Drop only when the
            # Urdu side is itself a formula and lost the English structure.
            if not re.search(r"[\u0600-\u06FF]{4,}", item["stemUr"]):
                reasons.append("lost formula")
        for english_opt, urdu_opt in zip(item["optionsEn"], item["optionsUr"]):
            if lost_math(english_opt, urdu_opt) and not re.search(r"[\u0600-\u06FF]", urdu_opt):
                reasons.append("lost formula")
                break
        if item["answer"] not in LETTERS:
            reasons.append("missing answer")
        item["valid"] = not reasons
        item["reasons"] = reasons
        if reasons:
            problems.append(f"q{number}: {', '.join(reasons)}")
        questions.append(item)
    return {"questions": questions, "problems": problems, "expected": expected}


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
    for number, slug in CHAPTERS.items():
        pdf = pdf_path(pdf_dir, number)
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": slug,
                "pdf": f"Maths/{pdf.name}",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
        print(
            f"ch{number}: {len(valid)}/{extracted['expected']} dropped {extracted['expected'] - len(valid)}",
            file=sys.stderr,
        )
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Mathematics)",
        "subject": "Mathematics",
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
