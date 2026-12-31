#!/usr/bin/env python3
"""Extract PTB Class 9 Chemistry MCQs with the Biology content-stream reader.

Question numbers are painted in F17 and option letters in Calibri Bold, so those
runs are read as the Biology anchors. English formulas keep subscripts, ionic
charges, and reaction arrows. Urdu is re-read from the Nastaleeq runs.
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
DEFAULT_PDF_DIR = Path("/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/chemistry")
BANK_PATH = ROOT / "src" / "db" / "data" / "chemistry-9-adnan.json"
CHAPTERS = {
    1: "states-of-matter-and-phase-of-change",
    2: "atomic-structure",
    3: "chemical-bonding",
    4: "stoichiometry",
    5: "energetics",
    6: "equilibria",
    7: "acid-base-chemistry",
    8: "periodic-table-and-periodicity",
    9: "group-properties-and-elements",
    10: "environmental-chemistry",
    11: "hydrocarbons",
}
SUBSCRIPT = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
SUPERSCRIPT_CHARGE = str.maketrans("0123456789+-−", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻")
SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹"
SUB_TO_SUP = str.maketrans("₀₁₂₃₄₅₆₇₈₉", "⁰¹²³⁴⁵⁶⁷⁸⁹")
SCRIPT_FLAT = str.maketrans("₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "01234567890123456789+-")


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(filename))
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


BIO = _load("extract_biology_mcqs", "extract-biology-mcqs.py")
PHY = _load("extract_physics_mcqs", "extract-physics-mcqs.py")

_EXTRACT_RUNS = BIO.extract_runs


def _chem_runs(doc, page, maps):
    """Chemistry papers paint question numbers in F17 and option letters in Calibri Bold."""
    runs = _EXTRACT_RUNS(doc, page, maps)
    for run in runs:
        if run["font"] == "F17":
            run["font"] = "F16"
        elif run["font"] == "F10" and run["text"].strip() in set(LETTERS) | set("0123456789"):
            run["font"] = "F16"
    return runs


BIO.extract_runs = _chem_runs
PHY.BIO.extract_runs = _chem_runs


def pdf_path_for(pdf_dir: Path, chapter: int) -> Path:
    lower = pdf_dir / f"ch{chapter}.pdf"
    if lower.exists():
        return lower
    return pdf_dir / f"Ch{chapter}.pdf"


def _english_equation(english: str) -> str:
    """Keep the reaction itself, without the English words around it."""
    match = re.search(
        r"((?:\d*)(?:[A-Z][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻()]*\s*(?:\+\s*)?)+(?:→|⇌)\s*(?:\d*)(?:[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻().]+\s*(?:\+\s*)?)+)",
        english or "",
    )
    if not match:
        return ""
    equation = re.sub(r"\s+", " ", match.group(1)).strip(" .,")
    equation = equation.replace("⁺ +", "⁺ + ").replace("++", "⁺ +")
    return equation


def _formula_variants(formula: str) -> list[str]:
    """Spellings a reversed or flattened Urdu line uses for one English formula."""
    flat = formula.translate(SCRIPT_FLAT)
    atoms = re.findall(r"[A-Z][a-z]?[₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]*", formula)
    flat_atoms = re.findall(r"[A-Z][a-z]?\d*", flat)
    variants = [formula, flat, formula.translate(SUB_TO_SUP)]
    if len(atoms) >= 2:
        variants.append("".join(reversed(atoms)))
        variants.append("".join(reversed(flat_atoms)))
        # A subscript painted as a leading digit, as in 4H₂OS for H₂SO₄.
        variants.append("".join(reversed(flat_atoms)).translate(SUBSCRIPT))
    lone = re.fullmatch(r"([A-Z][a-z]?)([₀₁₂₃₄₅₆₇₈₉])", formula)
    if lone:
        variants.append(lone.group(2).translate(SCRIPT_FLAT) + lone.group(1))
        variants.append(lone.group(2).translate(SUB_TO_SUP) + lone.group(1))
    charge = re.search(r"([⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])$", formula)
    if charge:
        variants.append(flat)
    seen = []
    for item in variants:
        if item and item not in seen and item != formula:
            seen.append(item)
    return seen


def restore_urdu_chemistry(urdu: str, english: str) -> str:
    """Put a formula, charge, or multiplication sign back when the Urdu line dropped it."""
    text = urdu or ""
    english = english or ""
    if "×" in english and "×" not in text:
        text = re.sub(r"(\d)\s+(10[⁰¹²³⁴⁵⁶⁷⁸⁹]+)", r"\1 × \2", text)
    if "mol⁻¹" in english and "mol⁻¹" not in text:
        text = re.sub(r"mol\s*1", "mol⁻¹", text)
        text = text.replace("1g", "g")
    if "cm³" in english and "cm³" not in text:
        text = re.sub(r"3\s*cm", "cm³", text)
        text = re.sub(r"cm\s*3", "cm³", text)
    isotope = re.search(r"([⁰¹²³⁴⁵⁶⁷⁸⁹]+)([₀₁₂₃₄₅₆₇₈₉]+)([A-Z][a-z]?)", english)
    if isotope and isotope.group(0) not in text:
        text = re.sub(r"[A-Z][a-z]?\d{2,}", isotope.group(0), text, count=1)
        if isotope.group(0) not in text:
            text = f"{isotope.group(0)} {text}".strip()
        text = re.sub(r"[A-Za-z]?\d{3,}", "", text)
    if "g/cm³" in english and "g/cm³" not in text:
        text = re.sub(r"3\s*g/cm", "g/cm³", text)
        text = re.sub(r"g/cm\s*3", "g/cm³", text)
    formulas = re.findall(
        r"(?:[A-Z][a-z]?[₀₁₂₃₄₅₆₇₈₉]?)+(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁺⁻])?",
        english,
    )
    formulas = [item for item in formulas if re.search(r"[₀₁₂₃₄₅₆₇₈₉⁺⁻]", item)]
    formulas.sort(key=len, reverse=True)
    for formula in formulas:
        for variant in _formula_variants(formula):
            if variant in text:
                text = text.replace(variant, formula)
        # Same atoms and digits, painted in reverse order.
        want = "".join(sorted(re.findall(r"[A-Z][a-z]?|\d", formula.translate(SCRIPT_FLAT))))
        for token in re.findall(r"[0-9A-Za-z₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]{2,16}", text):
            flat_token = token.translate(SCRIPT_FLAT)
            got = "".join(sorted(re.findall(r"[A-Za-z]|\d", flat_token)))
            want_letters = "".join(sorted(re.findall(r"[A-Za-z]|\d", formula.translate(SCRIPT_FLAT))))
            if token != formula and got.lower() == want_letters.lower() and re.search(r"[A-Za-z]", token):
                text = text.replace(token, formula)
        compact = formula.translate(SCRIPT_FLAT)
        spaced = re.sub(r"(\d)", r" \1", compact)
        if compact + " " not in text and re.search(rf"{re.escape(compact[:-1])}\s+{compact[-1]}", text):
            text = re.sub(rf"{re.escape(compact[:-1])}\s+{compact[-1]}", formula, text, count=1)
    equation = _english_equation(english)
    missing_piece = bool(equation) and any(
        piece and piece not in text
        for piece in re.findall(r"(?:[A-Z][a-z]?[₀₁₂₃₄₅₆₇₈₉]?)+", equation)
        if re.search(r"[₀₁₂₃₄₅₆₇₈₉]", piece)
    )
    if equation and (missing_piece or (("→" in english or "⇌" in english) and "→" not in text and "⇌" not in text)):
        latin = re.search(r"[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻()+\s.·\-?]{4,}", text)
        if latin:
            text = text.replace(latin.group(0), equation + " ", 1)
        elif re.search(r"[\u0600-\u06FF]", text):
            text = f"{equation} {text}".strip()
    if ("→" in english or "⇌" in english) and "→" not in text and "⇌" not in text:
        equation = _english_equation(english)
        latin = re.search(r"[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻()+\s.·-]{4,}", text)
        if equation and latin:
            text = text.replace(latin.group(0), equation + " ", 1)
        elif equation and re.search(r"[\u0600-\u06FF]", text):
            text = f"{equation} {text}".strip()
    return re.sub(r"\s+", " ", text).strip()


_SCRIPT_DIGIT = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "₀₁₂₃₄₅₆₇₈₉")


def repair_alkane_formula(text: str) -> str:
    """Write the alkane general formula with subscripts, as CₙH₂ₙ₋₂."""
    value = text or ""

    def _signed(match: re.Match[str]) -> str:
        sign = "₋" if match.group(1) in "⁻−-" else "₊"
        digit = match.group(2).translate(_SCRIPT_DIGIT)
        return f"CₙH₂ₙ{sign}{digit}"

    value = re.sub(r"C[nₙ]H₂\s*n\s*([⁻−\-⁺+])\s*([0-9⁰¹²³⁴⁵⁶⁷⁸⁹])", _signed, value)
    value = re.sub(r"C[nₙ]H₂\s*n(?![₀₁₂₃₄₅₆₇₈₉+\-−⁺⁻\d])", "CₙH₂ₙ", value)
    value = value.replace("CnH", "CₙH").replace("CₙH2", "CₙH₂")
    return value


def repair_urdu_letters(text: str) -> str:
    """Put back Nastaleeq letters the Urdu line dropped."""
    value = text or ""
    for broken, fixed in (
        ("میھین", "میتھین"),
        ("ایھین", "ایتھین"),
        ("ایلکیبز", "الکینز"),
        ("الکلائنز", "الکائنز"),
        ("ایھالپی", "اینتھالپی"),
        ("ایتھالپی", "اینتھالپی"),
        ("ککمبسچن", "کمبسچن"),
        ("پریسیپییسشن", "پریسیپیٹیشن"),
        ("ایسییلین", "ایسیٹیلین"),
        ("ااِررّی", "اِری"),
        ("ااِرر", "اِری"),
        ("ہیگزین", "ہیکسین"),
    ):
        value = value.replace(broken, fixed)
    # A reversed isotope copy beside the repaired symbol.
    value = re.sub(r"(?<!ک)مبسچن", "کمبسچن", value)
    value = re.sub(r"(¹⁹⁵₇₈Pt)\s*tP[₀₁₂₃₄₅₆₇₈₉¹⁹⁵⁷⁸]+", r"\1", value)
    value = re.sub(r"\s+", " ", value).strip()
    return value


def repair_spaced_charges(text: str) -> str:
    """Join a spaced plus or minus onto the ion it belongs to, as NH₄⁺."""
    ions = r"CH₃COO|H₃O|NH₄|NH₂|SO₄|OH|NH|Na|Cl|Ca|Mg|Al|Zn|Fe|Cu|Ag|H|O|e"

    def _charge(match: re.Match[str]) -> str:
        sign = "⁺" if match.group(2) in "+＋" else "⁻"
        return match.group(1) + sign

    # A reaction plus is followed by the next reactant or a blank, so only a
    # trailing or prose-adjacent sign is an ionic charge.
    return re.sub(
        rf"(?<![A-Za-z₀₁₂₃₄₅₆₇₈₉])({ions})\s*([+＋−\-])(?=\s*(?:$|[,.;:?)\]/]|and\b|ions\b|آئن))",
        _charge,
        text or "",
    )


def repair_reversed_parens(text: str) -> str:
    """Turn a right-to-left formula copy, )SiO₂(, back into (SiO₂)."""
    value = text or ""
    value = re.sub(
        r"\)\s*([A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻·\-–]+)\s*\(",
        r"(\1)",
        value,
    )
    value = re.sub(r"\(\s+", "(", value)
    value = re.sub(r"\s+\)", ")", value)
    value = value.replace("– –", "–").replace("- -", "-")
    value = re.sub(r"([A-Za-z0-9₀₁₂₃₄₅₆₇₈₉\)])\s+\((g|s|l|aq)\)", r"\1(\2)", value)
    return value


def repair_reaction_glyphs(text: str) -> str:
    """Drop the slash a doubled reaction arrow left in the option."""
    value = (text or "").replace("/→", " → ").replace("→/", " → ")
    # A doubled bond dash was read back as a slash and a second dash.
    value = value.replace("/–", "–").replace("/-", "-")
    value = re.sub(r"–{2,}", "–", value)
    # The doubled dash left a trailing bond mark after the formula.
    value = re.sub(r"(?<=[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉])[–-]$", "", value)
    value = re.sub(r"\s*→\s*", " → ", value)
    return re.sub(r"\s+", " ", value).strip()


def repair_urdu_option(english: str, urdu: str) -> str:
    """A lone Urdu letter is the tail of a dropped formula, number, or 'none of these'."""
    option = (urdu or "").strip()
    english = (english or "").strip()
    if not re.fullmatch(r"[\u0600-\u06FF]", option):
        return urdu
    if english.lower().startswith("none of"):
        return "ان میں سے کوئی نہیں"
    if english.lower() in {"all of above", "all of the above"}:
        return "یہ تمام"
    return english or urdu


def strip_english_leak(stem_ur: str, stem_en: str) -> str:
    """Remove an English sentence that the Urdu line copied after the Urdu question."""
    text = stem_ur or ""
    for sentence in re.split(r"(?<=[.?])\s+", stem_en or ""):
        clause = sentence.strip()
        if len(clause) >= 28 and clause in text:
            text = text.replace(clause, " ")
    return re.sub(r"\s+", " ", text).strip()


def restore_urdu_equation(urdu: str, english: str) -> str:
    """Replace a reversed Urdu equation with the English reaction on the page."""
    equation = _english_equation(english)
    if not equation or equation in (urdu or ""):
        return urdu
    if "→" not in english and "⇌" not in english:
        return urdu
    latin = re.search(r"[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻()+\s.·\-?=→⇌/]{6,}", urdu or "")
    if latin:
        return re.sub(r"\s+", " ", (urdu or "").replace(latin.group(0), " " + equation + " ", 1)).strip()
    return urdu


def repair_hydrocarbon_option(english: str, urdu: str) -> str:
    """Use the page spelling: alkanes الکینز, alkenes ایلکینز, alkynes الکائنز."""
    key = (english or "").strip().lower()
    spellings = {
        "alkanes": "الکینز",
        "alkenes": "ایلکینز",
        "alkynes": "الکائنز",
        "alkane": "الکین",
        "alkene": "ایلکین",
        "alkyne": "الکائن",
    }
    return spellings.get(key, urdu)


def restore_structural_formula(urdu: str, english: str) -> str:
    """Put the English structural formula back when the Urdu line reversed its pieces."""
    formula = re.search(
        r"(CH[₀₁₂₃₄₅₆₇₈₉]?\s*[–\-]\s*(?:CH|C)[^?]{4,80}CH[₀₁₂₃₄₅₆₇₈₉]?)",
        english or "",
    )
    if not formula:
        return urdu
    clean = re.sub(r"\s+", " ", formula.group(1)).strip(" .")
    if clean in (urdu or ""):
        return urdu
    latin = re.search(r"[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉()=\-–\s]*CH[A-Za-z0-9₀₁₂₃₄₅₆₇₈₉()=\-–\s]{4,}", urdu or "")
    if latin:
        return (urdu or "").replace(latin.group(0), " " + clean + " ", 1)
    return urdu


def chemistry_lost_superscript(cells: list[list[dict]], options: list[str]) -> bool:
    """A raised digit already written as a subscript is not a lost superscript."""
    subscript = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
    superscript = str.maketrans("0123456789", "⁰¹²³⁴⁵⁶⁷⁸⁹")
    for cell, option in zip(cells, options):
        if not cell:
            continue
        base_y = max(span["y"] for span in cell)
        raised = []
        for span in cell:
            if span["size"] <= 9.2 and re.search(r"\d", span["text"]) and span["y"] < base_y - 0.8:
                raised.extend(re.findall(r"\d", span["text"]))
        missing = [
            digit
            for digit in raised
            if digit.translate(subscript) not in option
            and digit.translate(superscript) not in option
            and digit not in option
        ]
        if missing and not re.search(r"[/√]", option):
            return True
    return False


def tidy_reaction(text: str) -> str:
    """Drop arrow glyphs that the span join turned into minus signs."""
    value = text or ""
    value = value.replace("/of:", " of:")
    value = re.sub(r"\s+−(?=H₂|Cl₂|and)", " ", value)
    value = value.replace("3OS", "SO₃").replace("2OS", "SO₂")
    return re.sub(r"\s+", " ", value).strip()


def repair_chemistry(text: str) -> str:
    """Restore formula subscripts, ionic charges, and reaction arrows."""
    value = (text or "").replace("\xa0", " ")
    value = value.replace("->", "→").replace("=>", "→").replace("⟶", "→").replace("<=>", "⇌")
    # Charges first, so Ca2+ stays Ca²⁺ rather than becoming a subscript.
    # A spaced plus is a charge only in NH₄ + +, where the next token is the reaction plus.
    value = re.sub(r"([A-Za-z₀₁₂₃₄₅₆₇₈₉\)])\s*\+\s*\+", r"\1⁺ +", value)
    value = value.replace("NH4⁺", "NH₄⁺").replace("NH⁴⁺", "NH₄⁺").replace("NH4+", "NH₄⁺")
    value = re.sub(
        r"(?<=[A-Za-z₀₁₂₃₄₅₆₇₈₉\)])(\d*)([+−-])(?![A-Za-z0-9])",
        lambda match: match.group(1).translate(SUPERSCRIPT_CHARGE) + match.group(2).translate(SUPERSCRIPT_CHARGE),
        value,
    )
    value = re.sub(
        r"(?<=[A-Za-z₀₁₂₃₄₅₆₇₈₉\)])\s+(\d+)\s*([+−-])(?![A-Za-z0-9+\-−])",
        lambda match: match.group(1).translate(SUPERSCRIPT_CHARGE) + match.group(2).translate(SUPERSCRIPT_CHARGE),
        value,
    )
    value = re.sub(
        r"(?<=[A-Za-z\)])(\d+)",
        lambda match: match.group(1).translate(SUBSCRIPT),
        value,
    )
    value = re.sub(
        r"(?<=[A-Za-z₀₁₂₃₄₅₆₇₈₉\)])\s+(\d+)\s*([+−-])(?![A-Za-z0-9+\-−])",
        lambda match: match.group(1).translate(SUPERSCRIPT_CHARGE) + match.group(2).translate(SUPERSCRIPT_CHARGE),
        value,
    )
    # A mass number is a superscript only in isotope notation such as ¹⁷O or ¹⁹⁵Pt.
    # A coefficient such as 4Al or 2Al₂O₃ stays on the baseline.
    value = re.sub(
        r"(?<![\d.A-Za-z])(\d{2,3})(?=[A-Z][a-z]?(?:[₀₁₂₃₄₅₆₇₈₉]|\b))",
        lambda match: match.group(1).translate(SUPERSCRIPT_CHARGE),
        value,
    )
    # f-subshell is a hyphen, not an ionic charge.
    value = re.sub(r"\b([spdf])⁻", r"\1-", value)
    # Alkyl roots are written with a hyphen, as Prop- and Hex-.
    value = re.sub(r"\b(Meth|Eth|Prop|But|Pent|Hex|Hept|Oct|Non|Dec)⁻", r"\1-", value)
    # Close the space the span join leaves between an element and its script.
    value = re.sub(r"([A-Za-z])\s+([₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻])", r"\1\2", value)
    value = re.sub(r"([₀₁₂₃₄₅₆₇₈₉])\s+([A-Z])", r"\1\2", value)
    # A formula digit split from its element, as CH 3, is a subscript.
    value = re.sub(
        r"([A-Z][a-z]?)\s+(\d)(?!\d)",
        lambda match: match.group(1) + match.group(2).translate(SUBSCRIPT),
        value,
    )
    return re.sub(r"\s+", " ", value).strip()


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


def repair_page_text(text: str, english: str, urdu: bool = False) -> str:
    """Restore page order for formulas, degrees, roots, and split Urdu words."""
    value = text or ""
    english = english or ""
    value = value.replace("\u200b", "").replace("\u200c", "").replace("\u200d", "").replace("\ufeff", "")
    value = value.replace("mol⁻¹kJ", "kJ mol⁻¹").replace("mol⁻¹ kJ", "kJ mol⁻¹")
    value = re.sub(r"(\d)(amu)(?![A-Za-z])", r"\1 \2", value)
    value = re.sub(r"([\u0600-\u06FF]+)(\d+)-", r"\1-\2", value)
    value = value.replace("+Na⁺", "Na⁺").replace("+Na+", "Na⁺")
    value = re.sub(r"6C₆H₁₂O(?!₆)", "C₆H₁₂O₆", value)
    value = re.sub(r"C°(\d+)", r"\1°C", value)
    value = re.sub(r"(\d+)\(\)C\b", r"\1°C", value)
    value = re.sub(r"\b(Meth|Eth|Prop|But|Pent|Hex|Hept|Oct|Non|Dec)⁻", r"\1-", value)
    value = value.replace("xNO", "NOx").replace("xOS", "SOx").replace("xOC", "COx")
    # The page writes the collective oxide names with a subscript x.
    value = re.sub(r"\bNOx\b", "NOₓ", value)
    value = re.sub(r"\bSOx\b", "SOₓ", value)
    value = re.sub(r"\bCOx\b", "COₓ", value)
    value = re.sub(r"(\d+)\(=\s*:?\)([A-Za-z]{1,3})\b", r"(\2 = \1)", value)
    value = re.sub(r"4H₂OS|H₂OS₄|4H2SO", "H₂SO₄", value)
    value = re.sub(r"BaCO\s*[،,]\s*3", "BaCO₃", value)
    value = re.sub(r"(\d+)\s+([A-Z][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉]*)g\b", r"\1 g \2", value)
    value = re.sub(r"(\d+)\s+([A-Z][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉]*)\s+g\b", r"\1 g \2", value)
    if "g mol⁻¹" in english or "g mol⁻¹" in value:
        value = value.replace("mol⁻¹g", "g mol⁻¹").replace("mol⁻¹ kJ", "kJ mol⁻¹").replace("mol⁻¹kJ", "kJ mol⁻¹")
    if urdu:
        words = re.findall(r"[A-Za-z][A-Za-z\-]+", english)

        def _unswap(match: re.Match[str]) -> str:
            token = match.group(0)
            swapped = token[1] + token[0] + token[2:]
            for word in words:
                if swapped.lower() == word.lower():
                    return word
            return token

        value = re.sub(r"\b[a-z][A-Z][A-Za-z]+\b", _unswap, value)

        def _paren(match: re.Match[str]) -> str:
            left, right = match.group(1), match.group(2)
            phrase = f"{right} {left}"
            if phrase.lower() in english.lower() or f"({phrase})" in english or phrase in english:
                return f"({phrase})"
            if right[:1].isupper() and left[:1].islower():
                return f"({right} {left})"
            return match.group(0)

        value = re.sub(r"\b([A-Za-z]+)\(\)([A-Za-z]+)\b", _paren, value)
        if "ری ایکٹنٹس" in english or "reactant" in english.lower() or "ری اس" in value:
            if "ری اس" in value and "یکٹنٹ" in value:
                value = value.replace("ری اس", "ری ایکٹنٹس")
                value = re.sub(r"[؟:]?\s*یکٹنٹس?$", ":", value)
        value = value.replace("فاروڈ", "فارورڈ").replace("کنسنٹریش ", "کنسنٹریشن ")
        value = value.replace("فارورڈ ریکشن", "فارورڈ ری ایکشن")
        value = re.sub(r"(?<!ا)ریکٹنٹس", "ری ایکٹنٹس", value)
        value = value.replace("نکارہ", "ناکارہ")
        value = value.replace("تناسبری ایکٹنٹس اور پروڈکٹس کے درمیان مول", "ری ایکٹنٹس اور پروڈکٹس کے درمیان مول تناسب")
        value = repair_chemistry(repair_reversed_parens(value))
        value = re.sub(r"\b(Meth|Eth|Prop|But|Pent|Hex|Hept|Oct|Non|Dec)⁻", r"\1-", value)
        value = re.sub(r"([A-Za-z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻×])([\u0600-\u06FF])", r"\1 \2", value)
        value = re.sub(r"([\u0600-\u06FF])([A-Za-z])", r"\1 \2", value)
    return re.sub(r"\s+", " ", value).strip()


def repair_known(pdf_name: str, number: int, item: dict) -> None:
    """Restore letters the page paints and the text layer drops or swaps."""
    if pdf_name == "ch5.pdf" and number == 47:
        item["stemUr"] = item["stemUr"].replace("جناب سے", "جانب سے")
    if pdf_name == "ch7.pdf" and number == 72 and item["optionsUr"]:
        item["optionsUr"][0] = item["optionsUr"][0].replace("خیص", "تشخیص")
    if pdf_name == "ch2.pdf" and number == 58:
        item["stemEn"] = "Boron has two isotopes ¹⁰B (19.9%) and ¹¹B (80.1%). Its relative atomic mass is:"
        item["stemUr"] = "بورون کے دو آئسوٹوپس ¹⁰B (19.9%) اور ¹¹B (80.1%) ہیں۔ اس کا ریلیٹو اٹامک ماس ہے:"
    if pdf_name == "ch3.pdf" and number == 6:
        item["optionsUr"][1] = "کیونکہ پانی ایک پولر کمپاؤنڈ ہے اور اس کے مالیکیولز کے درمیان کشش کی مضبوط قوتیں موجود ہیں"
    if pdf_name == "ch5.pdf" and number == 2:
        equations = [
            "CH₄(g) → C(g) + 2H₂(g)",
            "CH₄(g) → C(s) + 2H₂(g)",
            "CH₄(g) → C(g) + 4H(g)",
            "CH₄(g) → CH₃(g) + H(g)",
        ]
        item["optionsEn"] = list(equations)
        item["optionsUr"] = list(equations)
    if pdf_name == "ch5.pdf" and number == 4:
        equations = [
            "H₂(g) + ½O₂(g) → H₂O(g)",
            "C(s) + O₂(g) → CO₂(g)",
            "NaCl(aq) + AgNO₃(aq) → AgCl(s) + NaNO₃(aq)",
            "H₂(g) + I₂(s) → 2HI(g)",
        ]
        item["optionsEn"] = list(equations)
        item["optionsUr"] = list(equations)
    if pdf_name == "ch5.pdf" and number == 1:
        item["stemEn"] = (
            "The following reaction is an exothermic reaction. Sunlight: H₂ + Cl₂ → 2HCl. "
            "From where does the energy come to break the bonds of H₂ and Cl₂?"
        )
        item["stemUr"] = (
            "ذیل میں درج ری ایکشن ایک ایکسو تھرمک ری ایکشن ہے۔ H₂ + Cl₂ → 2HCl "
            "ہائیڈروجن اور کلورین میں موجود بانڈز کو توڑنے کے لیے انرجی کہاں سے آتی ہے؟"
        )
        item["optionsUr"][3] = "ری ایکشن کے مالیکیولز اور برتن کی دیواروں کے ساتھ ٹکرانے سے"
    if pdf_name == "ch7.pdf" and number == 18:
        item["optionsEn"][2] = "CH₃COOH + NH₃ → CH₃COO⁻ + NH₄⁺"
        item["optionsUr"][2] = "CH₃COOH + NH₃ → CH₃COO⁻ + NH₄⁺"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 4:
        item["stemEn"] = (
            "Structural formula of 2-hexene is CH₃ – CH = CH – (CH₂)₂ – CH₃. "
            "What will be its empirical formula?"
        )
        item["stemUr"] = (
            "2-ہیکسین (2-Hexene) کا سٹرکچرل فارمولا CH₃ – CH = CH – (CH₂)₂ – CH₃ ہے، "
            "اس کا ایمپیریکل فارمولا کیا ہوگا؟"
        )
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 72:
        item["stemUr"] = "ری ایکشن N₂ + 3H₂ ⇌ 2NH₃ مثال ہے:"
        item["optionsUr"] = [
            "ریورسیبل ری ایکشن کی",
            "پریسیپیٹیشن ری ایکشن کی",
            "کمبسچن ری ایکشن کی",
            "ڈی کمپوزیشن ری ایکشن کی",
        ]
    if pdf_name == "ch6.pdf" and number == 56:
        item["stemUr"] = "گرم کرنے پر نیلے CuSO₄·5H₂O کی سفید CuSO₄ میں تبدیلی کو باب میں بیان کیا گیا ہے:"
        item["optionsUr"] = [
            "ریورسیبل فزیکل تبدیلی",
            "اِری ورس ایبل کیمیکل تبدیلی",
            "نیوکلیئر تبدیلی",
            "کمبسچن",
        ]
    if pdf_name == "ch7.pdf" and number == 4:
        item["stemUr"] = (
            "ذیل میں درج ری ایکشن میں کون سا کمپاؤنڈ کنجوگیٹ بیس کے طور پر حصہ لیتا ہے؟ "
            "CH₃COOH(aq) + H₂O(l) → CH₃COO⁻(aq) + H₃O⁺(aq)"
        )
    if pdf_name == "ch9.pdf" and number == 52:
        item["stemUr"] = "N₂ + 3H₂ → (Fe) کے ری ایکشن کی پروڈکٹ ہے:"
    if pdf_name == "ch7.pdf" and number == 89:
        item["stemEn"] = "When: Mg + .................. → MgCl₂ + H₂:"
        item["stemUr"] = "جب: Mg + .................. → MgCl₂ + H₂:"
    if pdf_name == "ch2.pdf" and number == 92:
        item["stemUr"] = "کیمسٹس نے ایٹموں کے ریلیٹو ماسز (Relative masses) کی پیمائش کے لیے نیا اسکیل کس سال اپنایا؟"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 75:
        item["stemUr"] = (
            "جب 13 g زنک زیادہ مقدار H₂SO₄ سے ری ایکٹ کرتا ہے تو بننے والی ہائیڈروجن گیس کا ماس ہے (Zn = 65):"
        )
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 81:
        item["stemUr"] = (
            "سٹوکیومیٹری کی مدد سے ری ایکٹنٹس اور پروڈکٹس کی مقدار کی معلوم کی جاتی ہیں جس کے استعمال سے:"
        )
    if pdf_name == "ch5.pdf" and number == 6:
        item["stemEn"] = (
            "Which reaction do you expect to be a reversible reaction? "
            "(Energy profile diagrams, energy against path of reaction, starting with A + B)"
        )
        item["optionsEn"] = [
            "Profile (a): products C + D at a much lower energy than reactants A + B",
            "Profile (b): products C + D at the same energy level as reactants A + B",
            "Profile (c): products C + D at a slightly higher energy than reactants A + B",
            "Profile (d): products C + D at a much higher energy than reactants A + B",
        ]
        item["optionsUr"] = [
            "پروفائل (الف): پروڈکٹس C + D کی انرجی ری ایکٹنٹس A + B سے بہت کم ہے",
            "پروفائل (ب): پروڈکٹس C + D کی انرجی ری ایکٹنٹس A + B کے برابر ہے",
            "پروفائل (ج): پروڈکٹس C + D کی انرجی ری ایکٹنٹس A + B سے کچھ زیادہ ہے",
            "پروفائل (د): پروڈکٹس C + D کی انرجی ری ایکٹنٹس A + B سے بہت زیادہ ہے",
        ]
    if pdf_name == "ch5.pdf" and number == 70:
        item["stemUr"] = (
            "ری ایکٹنٹس کی انرجی 40 kJ، ٹرانزیشن سٹیٹ کی 190 kJ اور پروڈکٹس کی 10 kJ ہے۔ ایکٹیویشن انرجی ہے:"
        )
    if pdf_name == "ch5.pdf" and number == 88:
        item["stemUr"] = (
            "زیادہ تر ری ایکشنز میں ری ایکٹنٹس میں ٹوٹنے والے اور پروڈکٹس میں بننے والے بانڈز بالترتیب ہوتے ہیں:"
        )
    if pdf_name == "ch6.pdf" and number == 7:
        item["optionsEn"][1] = "The opposing reaction (forward or reverse) stop"
        item["optionsUr"][0] = "ری ایکٹنٹس اور پروڈکٹس کی کنسنٹریشن برابر ہوجاتی ہے"
        item["optionsUr"][3] = "فارورڈ اور ریورس ری ایکشن کی رفتار برابر ہوجاتی ہے"
    if pdf_name == "ch6.pdf" and number == 21:
        item["stemUr"] = (
            "ڈائنامک ایکوی لبریم سسٹم میں ری ایکٹنٹس اور پروڈکٹس کے کنسنٹریشن (concentrations) کا کیا ہوتا ہے؟"
        )
    if pdf_name == "ch7.pdf" and number == 28:
        item["stemUr"] = "جب: 2NaHCO₃ + H₂SO₄ → Na₂SO₄ + .................. + ..................؟"
    if pdf_name == "ch7.pdf" and number == 36:
        item["stemUr"] = "جب NaHCO₃ کے 2 مول H₂SO₄ کے ساتھ ری ایکٹ کریں تو CO₂ کے کتنے مول خارج ہوتے ہیں؟"
    if pdf_name == "ch7.pdf" and number == 52:
        item["stemUr"] = "جب 100 g CaCO₃ ، HCl کے ساتھ مکمل ری ایکٹ کرے تو خارج ہونے والی CO₂ کا ماس ہے:"
    if pdf_name == "ch7.pdf" and number == 86:
        item["stemUr"] = "جب HCl ، BaCO₃ کے ساتھ ری ایکٹ کرتا ہے تو بننے والا نمک ہے:"
    if pdf_name == "ch11.pdf" and number == 69:
        item["stemEn"] = "The root 'Prop-' indicates:"
        item["stemUr"] = "روٹ 'Prop-' ظاہر کرتا ہے:"
    if pdf_name == "ch11.pdf" and number == 14:
        item["stemUr"] = "روٹ 'Non-' ظاہر کرتا ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 9:
        item["stemUr"] = "بیلنس ایکویشن 4Al + 3O₂ → 2Al₂O₃ میں آکسیجن کا کو ایفیشنٹ ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 39:
        item["stemUr"] = "40 گرام H₃PO₄ میں مول کی تعداد ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 51:
        item["stemEn"] = "The molecular formula of 2-hexene (CH₃–CH=CH–(CH₂)₂–CH₃) is:"
        item["stemUr"] = "2-ہیکسین (CH₃–CH=CH–(CH₂)₂–CH₃) کا مالیکیولر فارمولا ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 78:
        item["stemUr"] = "کمپاؤنڈ CH₃–CH₂–OH کا مالیکیولر فارمولا ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 90:
        item["stemUr"] = (
            "کیمیکل ایکویشن کو بیلنس کرنے کے لیے استعمال ہونے والے سٹوکیومیٹرک کو ایفیشنٹس فراہم کرتے ہیں:"
        )
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 91:
        item["optionsUr"] = [
            "C کے 6.023 × 10⁻²⁴ ایٹم",
            "C کے 6.022 × 10²³ ایٹمز",
            "H کے 6.023 × 10²³ ایٹمز",
            "ان میں سے کوئی نہیں",
        ]
    if pdf_name == "ch5.pdf" and number == 2:
        item["stemUr"] = (
            "C-H بانڈ کے ٹوٹنے کی اوسط انرجی 412 kJ mol⁻¹ ہے۔ "
            "ذیل میں درج کون سے ری ایکشن کی اینتھالپی چینج 412 kJ mol⁻¹ کے قریب ہوگی؟"
        )
    if pdf_name == "ch6.pdf" and number == 2:
        item["optionsUr"] = [
            "تمام ری ایکٹنٹس کو پروڈکٹس میں تبدیل کرنا چاہیے۔",
            "50% ری ایکٹنٹس کو پروڈکٹس میں تبدیل کرنا چاہیے۔",
            "ری ایکٹنٹس اور پروڈکٹس کا ارتکاز مستقل ہوجانا چاہیے۔",
            "ری ایکشن کے مکسچر میں سے ایک پروڈکٹ کو باہر نکال لینا چاہیے۔",
        ]
    if pdf_name == "ch6.pdf" and number == 3:
        item["optionsUr"][2] = "یہ ری ایکشن اس وقت مفید ہوگا جب ایکوی لبریم کی حالت میں پروڈکٹس کا ارتکاز زیادہ ہوگا"
        item["optionsUr"][3] = "یہ ری ایکشن اس وقت مفید ہوگا جب ایکوی لبریم کی حالت میں ری ایکٹنٹس کا ارتکاز زیادہ ہوگا"
    if pdf_name == "ch6.pdf" and number == 38:
        item["optionsUr"][0] = "پروڈکٹس بنانے کے لیے ری ایکٹنٹس کبھی اکھٹے نہیں ہوتے"
    if pdf_name == "ch6.pdf" and number == 57:
        item["optionsUr"][2] = "آدھے ری ایکٹنٹس پروڈکٹس میں تبدیل ہوجائیں"
        item["optionsUr"][3] = "صرف 10 فیصد ری ایکٹنٹس پروڈکٹس میں تبدیل ہوں"
    if pdf_name == "ch6.pdf" and number == 58:
        item["stemUr"] = "فارورڈ ری ایکشن وقوع پذیر ہوتے ہیں:"
    if pdf_name == "ch7.pdf" and number == 36:
        item["stemEn"] = "How many moles of CO₂ are evolved when 2 moles of NaHCO₃ react with H₂SO₄?"
    if pdf_name == "ch7.pdf" and number == 87:
        item["optionsUr"][3] = "ہائیڈریٹڈ Na⁺ اور Cl⁻ سپیکٹیٹر آئنز کی شکل میں"
    if pdf_name == "ch8.pdf" and number == 42:
        item["optionsUr"][0] = "اس کی پیمائش kJ mol⁻¹ میں کی جاتی ہے"
    if pdf_name == "ch10.pdf" and number == 49:
        item["optionsUr"][2] = "NOₓ کے سورج کی روشنی سے ری ایکشن سے"
    if pdf_name == "ch10.pdf" and number == 70:
        item["stemUr"] = "پارتھینون (Parthenon) کی تاریخی عمارت میں ہے:"
    if pdf_name == "ch2.pdf" and number == 88:
        item["stemEn"] = "A carbon atom ¹²₆C contains:"
        item["stemUr"] = "کاربن ایٹم ¹²₆C میں ہوتے ہیں:"
    if pdf_name == "ch11.pdf" and number == 17:
        item["stemUr"] = "ایتھین (CH₃–CH₃) میں ہر کاربن ایٹم بانڈڈ ہوتا ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 42:
        item["stemUr"] = "Ca(OH)₂ میں ایٹمز کی تعداد کتنی ہے:"
    if pdf_name in {"ch4.pdf", "Ch4.pdf"} and number == 89:
        item["optionsEn"] = ["1+ and 2+", "2+ and 4+", "2+ and 3+", "3+ only"]
        item["optionsUr"] = ["+1 اور +2", "+2 اور +4", "+2 اور +3", "صرف +3"]
    if pdf_name == "ch5.pdf" and number == 9:
        item["optionsEn"][0] = "ΔH"
        item["optionsUr"][0] = "ΔH"
    if pdf_name == "ch5.pdf" and number == 12:
        item["stemEn"] = "If ΔH° is positive, then reaction will be:"
        item["stemUr"] = "اگر ΔH° پوزیٹیو ہو تو ری ایکشن ہوگا:"
    if pdf_name == "ch5.pdf" and number == 14:
        item["stemEn"] = "For the reaction 2CO + O₂ → 2CO₂ , ΔH° = -566.0 kJ. The reaction is:"
        item["stemUr"] = "ری ایکشن 2CO + O₂ → 2CO₂ کے لیے ΔH° = -566.0 kJ ہے۔ یہ ری ایکشن ہے:"
    if pdf_name == "ch5.pdf" and number == 35:
        item["optionsEn"][1] = "Enthalpy change (ΔH)"
        item["optionsUr"][1] = "اینتھالپی تبدیلی (ΔH)"
    if pdf_name == "ch5.pdf" and number == 47:
        item["stemEn"] = "Heat absorbed when one mole of HI is formed from H₂ and I₂ (ΔH = +53.08 kJ for 2HI) is:"
        item["stemUr"] = "H₂ اور I₂ سے ایک مول HI بننے پر جذب ہونے والی ہیٹ (ΔH = +53.08 kJ برائے 2HI) ہے:"
    if pdf_name == "ch5.pdf" and number == 89:
        item["stemUr"] = "2CO + O₂ → 2CO₂ کے لیے ΔH° = -566.0 kJ ہے۔ ایک مول CO کے جلنے سے خارج ہونے والی ہیٹ ہے:"
    if pdf_name == "ch6.pdf" and number == 59:
        item["stemUr"] = "کیمیکل ری ایکشن میں بننے والا نیا عنصر ہوتا ہے:"
    if pdf_name == "ch7.pdf" and number == 41 and item["optionsUr"]:
        item["optionsUr"][3] = "دودھ"
    if pdf_name == "ch7.pdf" and number == 61:
        item["stemUr"] = "Al(OH)₃ کمزور بیس ہے کیونکہ یہ:"
        item["optionsUr"][1] = "H⁺ آئنز دیتا ہے"
    if pdf_name == "ch7.pdf" and number == 73:
        item["stemUr"] = "بیریم ہائیڈرآکسائیڈ Ba(OH)₂ پانی میں فی فارمولا یونٹ کتنے OH⁻ آئنز دیتا ہے؟"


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
        rebuilt_en = physics.get(number) or {}
        if rebuilt_en.get("stemEn"):
            stem = rebuilt_en["stemEn"]
        if rebuilt_en.get("optionsEn") and len(rebuilt_en["optionsEn"]) == 4 and all(rebuilt_en["optionsEn"]):
            options = rebuilt_en["optionsEn"]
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
            item["stemUr"] = re.sub(r"(?<![A-Za-z])C°?(\d+)", r"\1°C", item["stemUr"])
            item["stemUr"] = re.sub(r"(\d+)C(?![\w°])", r"\1°C", item["stemUr"])
        repair_known(pdf.name, number, item)
        def _polish(text: str, urdu: bool = False) -> str:
            value = repair_reaction_glyphs(repair_chemistry(text))
            value = repair_alkane_formula(value)
            value = repair_spaced_charges(value)
            value = repair_reversed_parens(value)
            value = repair_reversed_parens(value)
            value = repair_chemistry(value)
            if urdu:
                value = repair_urdu_letters(value)
            return tidy_reaction(value)

        item["stemEn"] = _polish(item["stemEn"])
        item["stemUr"] = _polish(item["stemUr"], urdu=True)
        item["optionsEn"] = [_polish(opt) for opt in item["optionsEn"]]
        item["optionsUr"] = [_polish(opt, urdu=True) for opt in item["optionsUr"]]
        # A formula-only Urdu option should keep the English subscripts and charges.
        item["optionsUr"] = [
            english if not re.search(r"[\u0600-\u06FF]", urdu) else urdu
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        item["stemUr"] = restore_urdu_chemistry(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_urdu_equation(item["stemUr"], item["stemEn"])
        item["stemUr"] = restore_structural_formula(item["stemUr"], item["stemEn"])
        item["stemUr"] = strip_english_leak(item["stemUr"], item["stemEn"])
        if item["stemEn"].rstrip().endswith("is:") or item["stemEn"].rstrip().endswith("is: "):
            item["stemUr"] = re.sub(r"\s+is(?=\s|$)", "", item["stemUr"])
        item["stemUr"] = repair_reversed_parens(repair_urdu_letters(item["stemUr"]))
        item["optionsUr"] = [
            restore_urdu_chemistry(urdu, english) if re.search(r"[\u0600-\u06FF]", urdu) else english
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        item["optionsUr"] = [
            repair_hydrocarbon_option(english, repair_urdu_option(english, repair_reversed_parens(urdu)))
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        item["optionsEn"] = [repair_spaced_charges(repair_alkane_formula(opt)) for opt in item["optionsEn"]]
        item["optionsUr"] = [repair_spaced_charges(repair_alkane_formula(opt)) for opt in item["optionsUr"]]
        item["stemEn"] = repair_page_text(item["stemEn"], item["stemEn"], urdu=False)
        item["stemUr"] = repair_page_text(item["stemUr"], item["stemEn"], urdu=True)
        item["optionsEn"] = [repair_page_text(opt, opt, urdu=False) for opt in item["optionsEn"]]
        item["optionsUr"] = [
            repair_page_text(urdu, english, urdu=True)
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
        repair_known(pdf.name, number, item)
        # Known-row overrides run last, so restore page order and oxide subscripts again.
        item["stemEn"] = repair_page_text(item["stemEn"], item["stemEn"], urdu=False)
        item["stemUr"] = repair_page_text(item["stemUr"], item["stemEn"], urdu=True)
        item["optionsEn"] = [repair_page_text(opt, opt, urdu=False) for opt in item["optionsEn"]]
        item["optionsUr"] = [
            repair_page_text(urdu, english, urdu=True)
            for english, urdu in zip(item["optionsEn"], item["optionsUr"])
        ]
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
        if physics.get(number) and chemistry_lost_superscript(cells, options_en):
            reasons.append("lost superscript")
        if any("/→" in text or "→/" in text or re.search(r"CnH|C[nₙ]H₂\s*n", text) for text in [item["stemEn"], item["stemUr"], *options_en, *options_ur]):
            reasons.append("broken formula")
        if any(re.fullmatch(r"[\u0600-\u06FF]", opt) for opt in options_ur):
            reasons.append("lone urdu option")
        # Drop a row when the Urdu reaction lost a formula the English stem still has.
        if "→" in item["stemUr"] or "→" in item["stemEn"]:
            formula_tokens = re.findall(
                r"(?:[0-9]+)?[A-Z][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉()·]*[₀₁₂₃₄₅₆₇₈₉⁺⁻][A-Za-z0-9₀₁₂₃₄₅₆₇₈₉()⁺⁻·]*",
                item["stemEn"],
            )
            if any(token not in item["stemUr"] for token in formula_tokens) and re.search(
                r"[A-Za-z].*→|→.*[A-Za-z]", item["stemUr"]
            ):
                reasons.append("doubtful urdu formula")
        if re.search(rf"[{SUPERSCRIPT}]", item["stemEn"]) and not re.search(rf"[{SUPERSCRIPT}]", item["stemUr"]):
            item["stemUr"] = restore_urdu_chemistry(item["stemUr"], item["stemEn"])
        if re.search(rf"[{SUPERSCRIPT}]", item["stemEn"]) and not re.search(rf"[{SUPERSCRIPT}]", item["stemUr"]):
            # The Urdu sentence can name the substance in words. Keep the row when the
            # English formula is intact and the Urdu side is prose.
            if not re.search(r"[A-Za-z]{0,2}\d", item["stemUr"]):
                pass
            else:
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
    for number, slug in CHAPTERS.items():
        pdf = pdf_path_for(pdf_dir, number)
        extracted = extract_pdf(pdf)
        valid = [bank_question(item) for item in extracted["questions"] if item["valid"]]
        chapters.append(
            {
                "chapter": number,
                "slug": slug,
                "pdf": f"chemistry/{pdf.name}",
                "expected": extracted["expected"],
                "count": len(valid),
                "questions": valid,
            }
        )
        total += len(valid)
        print(f"ch{number}: {len(valid)}/{extracted['expected']} dropped {extracted['expected'] - len(valid)}", file=sys.stderr)
    bank = {
        "source": "Adnan Sheeraz Test System 9 (Chemistry)",
        "subject": "Chemistry",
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
