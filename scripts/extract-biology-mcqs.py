#!/usr/bin/env python3
"""Extract Adnan Sheeraz Class 9 Biology MCQs from Biology/ch1.pdf–ch10.pdf.

Urdu in these Chrome PDFs is emitted as visual Nastaleeq runs. CID order inside
each run is reversed into logical letters, ActualText supplies letters whose
ToUnicode entries are empty, and the run stream is read in reverse so stacked
letters keep their logical order.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pymupdf

for _stream in (sys.stdout, sys.stderr):
    _reconfigure = getattr(_stream, "reconfigure", None)
    if callable(_reconfigure):
        _reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
PDF_DIR = ROOT / "Biology"
OUT_PATH = ROOT / "src" / "db" / "data" / "biology-9-adnan.json"

CHAPTERS = {
    1: "the-science-of-biology",
    2: "biodiversity",
    3: "the-cell",
    4: "cell-cycle",
    5: "tissues-organs-and-organ-system",
    6: "biomolecules",
    7: "enzymes",
    8: "bioenergetics",
    9: "plant-physiology",
    10: "reproduction-in-plants",
}
EXPECTED = {n: (98 if n == 7 else 100) for n in range(1, 11)}
URDU_FONT = "F14"
LATIN_FONTS = {"F9", "F10", "F11", "F13", "F15", "F16"}
LETTERS = "ABCD"


def load_tounicode(doc: pymupdf.Document, xref: int) -> dict[int, str]:
    text = doc.xref_stream(xref).decode("latin1")
    mapping: dict[int, str] = {}
    for block in re.findall(r"beginbfchar(.*?)endbfchar", text, flags=re.S):
        for match in re.finditer(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]*)>", block):
            src = int(match.group(1), 16)
            dst = match.group(2)
            chars = "".join(
                chr(int(dst[i : i + 4], 16)) for i in range(0, len(dst), 4) if i + 4 <= len(dst)
            )
            mapping[src] = chars.replace("\x00", "")
    for block in re.findall(r"beginbfrange(.*?)endbfrange", text, flags=re.S):
        for match in re.finditer(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block
        ):
            start, end, base = (int(match.group(i), 16) for i in (1, 2, 3))
            if 0 <= end - start <= 10000:
                for offset, cid in enumerate(range(start, end + 1)):
                    mapping.setdefault(cid, chr(base + offset))
    return mapping


def font_maps(doc: pymupdf.Document) -> dict[str, dict[int, str]]:
    maps: dict[str, dict[int, str]] = {}
    for xref in range(1, doc.xref_length()):
        try:
            obj = doc.xref_object(xref)
        except Exception:
            continue
        if "/ToUnicode" not in obj or "/Subtype /Type0" not in obj:
            continue
        tu = re.search(r"/ToUnicode\s+(\d+)\s+0\s+R", obj)
        base = re.search(r"/BaseFont\s*/([^\s/>]+)", obj)
        if tu and base:
            maps[base.group(1)] = load_tounicode(doc, int(tu.group(1)))
    return maps


def tokenize(content: str) -> list[tuple[str, object]]:
    tokens: list[tuple[str, object]] = []
    i = 0
    n = len(content)
    while i < n:
        char = content[i]
        if char.isspace():
            i += 1
            continue
        if char == "<":
            if i + 1 < n and content[i + 1] == "<":
                tokens.append(("op", "<<"))
                i += 2
                continue
            end = content.find(">", i)
            tokens.append(("hex", content[i + 1 : end]))
            i = end + 1
            continue
        if char == ">" and i + 1 < n and content[i + 1] == ">":
            tokens.append(("op", ">>"))
            i += 2
            continue
        if char in "[]":
            tokens.append(("op", char))
            i += 1
            continue
        if char == "/":
            j = i + 1
            while j < n and content[j] not in " \t\r\n[]<>()/":
                j += 1
            tokens.append(("name", content[i + 1 : j]))
            i = j
            continue
        if char == "(":
            i += 1
            while i < n and content[i] != ")":
                i += 2 if content[i] == "\\" else 1
            i += 1
            tokens.append(("str", ""))
            continue
        j = i
        while j < n and not content[j].isspace() and content[j] not in "[]<>()/":
            j += 1
        word = content[i:j]
        if re.fullmatch(r"[-+]?(?:\d+\.\d*|\.\d+|\d+)", word):
            tokens.append(("num", float(word)))
        else:
            tokens.append(("op", word))
        i = j
    return tokens


def decode_cids(mapping: dict[int, str], hex_text: str, reverse_cids: bool) -> str:
    cids = [int(hex_text[i : i + 4], 16) for i in range(0, len(hex_text), 4)]
    parts = [mapping.get(cid, "") for cid in cids]
    if reverse_cids:
        parts.reverse()
    return "".join(parts)


def extract_runs(doc: pymupdf.Document, page: pymupdf.Page, maps: dict[str, dict[int, str]]):
    font_names = {font[4]: font[3] for font in page.get_fonts(full=True)}
    tokens = tokenize(page.read_contents().decode("latin1"))
    font = None
    x = y = 0.0
    stack: list[dict | None] = []
    runs = []
    i = 0
    nums: list[float] = []
    order = 0
    while i < len(tokens):
        kind, value = tokens[i]
        if kind == "num":
            nums.append(float(value))
            i += 1
            continue
        if kind == "name":
            if i + 2 < len(tokens) and tokens[i + 1][0] == "num" and tokens[i + 2] == ("op", "Tf"):
                font = str(value)
                i += 3
                nums = []
                continue
            nums = []
            i += 1
            continue
        if kind == "op" and value == "Tm" and len(nums) >= 6:
            x, y = nums[-2], nums[-1]
            nums = []
            i += 1
            continue
        if kind == "op" and value in ("Td", "TD") and len(nums) >= 2:
            x += nums[-2]
            y += nums[-1]
            nums = []
            i += 1
            continue
        if kind == "hex" and i + 1 < len(tokens) and tokens[i + 1] == ("op", "Tj"):
            base = font_names.get(font or "", "")
            mapping = maps.get(base, {})
            urdu = font == URDU_FONT
            if stack and stack[-1] and not stack[-1]["emitted"]:
                text = stack[-1]["text"]
                stack[-1]["emitted"] = True
            else:
                text = decode_cids(mapping, str(value), reverse_cids=urdu)
            if text:
                runs.append(
                    {
                        "x": x,
                        "y": y,
                        "text": text.replace("\xa0", " "),
                        "font": font,
                        "urdu": urdu,
                        "order": order,
                    }
                )
                order += 1
            i += 2
            nums = []
            continue
        if kind == "op" and value == "BDC":
            actual = None
            for j in range(i - 1, max(-1, i - 14), -1):
                if (
                    tokens[j] == ("name", "ActualText")
                    and j + 1 < len(tokens)
                    and tokens[j + 1][0] == "hex"
                ):
                    hex_text = str(tokens[j + 1][1])
                    actual = "".join(
                        chr(int(hex_text[t : t + 4], 16)) for t in range(0, len(hex_text), 4)
                    ).replace("\ufeff", "")
                    break
                if tokens[j][0] == "op" and tokens[j][1] in ("BT", "ET", "EMC"):
                    break
            stack.append({"text": actual.replace("\xa0", " "), "emitted": False} if actual else None)
            nums = []
            i += 1
            continue
        if kind == "op" and value == "EMC":
            if stack:
                stack.pop()
            nums = []
            i += 1
            continue
        nums = []
        i += 1
    return runs


def cluster_lines(runs: list[dict], y_tol: float) -> list[list[dict]]:
    ordered = sorted(runs, key=lambda run: (run["y"], run["x"]))
    lines: list[list[dict]] = []
    for run in ordered:
        if not lines:
            lines.append([run])
            continue
        ys = [item["y"] for item in lines[-1]]
        if abs(run["y"] - (sum(ys) / len(ys))) <= y_tol:
            lines[-1].append(run)
        else:
            lines.append([run])
    return lines


def join_latin(line: list[dict]) -> str:
    parts = sorted(line, key=lambda run: (run["x"], run["order"]))
    text = ""
    prev = None
    for run in parts:
        piece = run["text"]
        if (
            prev
            and piece.strip()
            and prev["text"].strip()
            and not text.endswith(" ")
            and not piece.startswith(" ")
            and run["x"] - (prev["x"] + max(len(prev["text"]), 1) * 4.2) > 14
        ):
            text += " "
        text += piece
        prev = run
    return re.sub(r"[ \t]+", " ", text).strip()


def formula_already_extracted(span: dict, latin_runs: list[dict]) -> bool:
    needle = re.sub(r"\s+", "", span["text"])
    if not needle:
        return True
    if span["x"] > 520:
        # Right-side question numbers such as 98 are not option text.
        if re.fullmatch(r"\d{1,3}", needle):
            return True
        nearby = [run for run in latin_runs if abs(run["y"] - span["y"]) <= 16 and run["x"] < 520]
        joined = re.sub(r"\s+", "", "".join(run["text"] for run in nearby))
        return needle in joined
    # Bare numbers are already in the content stream. Re-adding them
    # duplicates option values and drops marks like 100 into the stem.
    if needle == "100":
        return True
    if re.fullmatch(r"[\d.,]+", needle):
        # Verse numbers and option values sit a few points below the formula word.
        nearby = [run for run in latin_runs if abs(run["y"] - span["y"]) <= 16]
        joined = re.sub(r"\s+", "", "".join(run["text"] for run in nearby))
        return needle in joined
    nearby = [
        run
        for run in latin_runs
        if abs(run["y"] - span["y"]) <= 12 and abs(run["x"] - span["x"]) <= 180
    ]
    joined = re.sub(r"\s+", "", "".join(run["text"] for run in sorted(nearby, key=lambda run: run["x"])))
    if needle in joined:
        return True
    line = [run for run in latin_runs if abs(run["y"] - span["y"]) <= 4 and run["text"].strip()]
    left = [run for run in line if run["x"] < span["x"]]
    right = [run for run in line if run["x"] > span["x"]]
    if left and right:
        prev = max(left, key=lambda run: run["x"])
        nxt = min(right, key=lambda run: run["x"])
        if nxt["x"] - prev["x"] < 12:
            return True
    # The Urdu column repeats labels such as 3N( beside the English (3n).
    if needle.lower().startswith("3n"):
        line = [run for run in latin_runs if abs(run["y"] - span["y"]) <= 16]
        line_text = re.sub(r"\s+", "", "".join(run["text"] for run in line)).lower()
        return "3n" in line_text.replace("(", "").replace(")", "")
    return False


def repair_formula_option(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    formula = r"(CO2|O2|H2O|N2)"
    match = re.fullmatch(rf"{formula} {formula} and", text)
    if match:
        return f"{match.group(1)} and {match.group(2)}"
    match = re.fullmatch(rf"{formula} ([A-Za-z][A-Za-z0-9 ,'-]*) and", text)
    if match:
        return f"{match.group(2)} and {match.group(1)}"
    match = re.fullmatch(rf"{formula} (Acetyl coenzyme-A), and NADH", text)
    if match:
        return f"{match.group(2)}, {match.group(1)} and NADH"
    match = re.fullmatch(rf"{formula} ([A-Za-z][A-Za-z0-9 ,'-]*)", text)
    if match and match.group(2) not in {"and", "Lactic acid"}:
        return f"{match.group(2)} {match.group(1)}"
    if text == "CO2 Lactic acid":
        return "Lactic acid"
    if text == "H2O and":
        return "CO2 and H2O"
    return text


def clean_urdu_stem(text: str) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"([؟:۔])\s*[\u0600-\u06FF]$", r"\1", text)
    text = re.sub(r"ہیںنت$", "ہیں", text)
    text = text.replace("کواس", "کو اس").replace("ہےاور", "ہے اور")
    text = text.replace("سورۃض", "سورۃ")
    if text.endswith("؟") or text.endswith("?") or text.endswith(":") or text.endswith("۔"):
        return text.strip()
    return text.strip()


def line_is_option(line: list[dict]) -> bool:
    if not line:
        return False
    text = join_latin(line).replace(" ", "")
    if text in {"A", "B", "C", "D", "ABCD"}:
        return False
    xs = [run["x"] for run in line]
    min_x, max_x = min(xs), max(xs)
    # Option rows start near the left margin too, but they span the four columns.
    # A wrapped stem stays on the left and does not cross the option columns.
    return min_x >= 48 or (max_x - min_x > 180 and min_x >= 30)


def latinish(text: str) -> bool:
    stripped = text.strip()
    return bool(stripped) and all(ord(char) < 128 for char in stripped)


def urdu_visual_lines(runs: list[dict]) -> list[list[dict]]:
    """Group Nastaleeq spans into visual lines without sorting spans by y.

    Same-line ligatures can sit a few points off the baseline. A second baseline
    with several glyphs is a wrapped line, even when it is only about 8 pt lower.
    """
    if not runs:
        return []
    counts: dict[int, int] = {}
    for run in runs:
        key = round(run["y"])
        counts[key] = counts.get(key, 0) + 1
    baseline = min(counts, key=lambda y: (-counts[y], y))
    lower = [run for run in runs if run["y"] - baseline >= 8]
    if not lower:
        return [runs]
    lower_text = join_urdu(lower).strip(" ۔:")
    substantial = any(len(run["text"].strip()) >= 3 or " " in run["text"] for run in lower)
    continuation = lower_text in {"ہے", "ہیں", "کا", "کی", "کے", "میں", "سے", "کو", "اور", "تھا", "تھی", "گا", "گی"}
    if not substantial and not continuation:
        return [runs]
    wrap_ys = sorted({round(run["y"]) for run in lower})
    lines: dict[int, list[dict]] = {baseline: [run for run in runs if run not in lower]}
    for y in wrap_ys:
        lines[y] = []
    for run in lower:
        owner = min(wrap_ys, key=lambda y: abs(y - run["y"]))
        lines[owner].append(run)
    return [lines[key] for key in [baseline, *wrap_ys] if lines[key]]


# Exact Urdu option repairs for rows whose PDF line order or split glyphs
# were not recovered by stream joining. Keyed by English stem, then option index.
URDU_OPTION_FIXES = {
    "Which of the following is an example of a competitive inhibitor?": {
        2: "کینسر کے علاج میں استعمال ہونے والی کچھ دوائیں",
    },
    "Which of the following statement describes the aim of classification:": {
        1: "جانداروں کی اصلیت کی وجہ تلاش کرنے کے لیے",
        2: "جانداروں کے درمیان ارتقائی تعلقات تلاش کرنا",
    },
    "What is cell specialization?": {
        2: "ملٹی سیلولر جانداروں میں نئے سیلز بنانے کا عمل",
    },
    "Cellular respiration involves:": {
        0: "انرجی پیدا کرنے کے لیے خوراک گلوکوز کو کاربن ڈائی آکسائیڈ اور پانی میں آکسائیڈائز کرنا",
        2: "سورج کی روشنی کو گلوکوز اور آکسیجن میں بدلنا",
    },
    "What do scientists do to test a theory?": {
        1: "تجربات کے ذریعے اسے غلط ثابت کرنے کی کوشش کریں",
    },
    "Dinosaur fossils provide evidence of:": {
        0: "زمین پر گھومنے والے دیوقامت رینگنے والے جانوروں کا",
    },
    "What happens when the pH changes for an enzyme?": {
        1: "یہ ایکٹو سائٹ پر امائنو ایسڈز کی آئیونائزیشن کو تبدیل کرتا ہے، اینزائم کی سرگرمی کو سست یا روک دیتا ہے۔",
    },
    "Photosynthesis is the process of:": {
        1: "سورج کی روشنی کا استعمال کرتے ہوئے کاربن ڈائی آکسائیڈ اور پانی کو گلوکوز اور آکسیجن میں تبدیل کرنا",
        3: "خوراک کو کاربن ڈائی آکسائیڈ اور پانی میں آکسائیڈائز کرنا",
    },
    "What happens to the substrate after the enzyme catalyzes the reaction?": {
        0: "یہ تبدیل نہیں ہوتی اور اسے ایکٹو سائٹ میں محفوظ کیا جانا چاہیے",
    },
    "Which of these is a function of the human skeletal system?": {
        0: "معدنیات ذخیرہ کرنا اور خون کے سیلز پیدا کرنا",
        2: "بے کار مادے نکالنے کے لیے خون کو فلٹر کرنا",
    },
    "Which of the following events occurs during prophase:": {
        1: "سپنڈل فائبر کا سنٹرو میئر کے ساتھ منسلک ہونا",
    },
    "The verse of Sura Al-Ambia hints at:": {
        3: "تمام جانداروں کی پانی میں مشترکہ ابتدا کی طرف",
    },
    "In complex metabolic reactions, how do enzymes function?": {
        1: "ایک سے زیادہ اینزائم ترتیب سے کام کرتے ہیں، مخصوص مراحل کو تیز کرتے ہیں",
        3: "اینزائم ری ایکشنز کو تیز کرتے ہیں لیکن ایک دوسرے کے ساتھ تعامل نہیں کرتے",
    },
    "In a plant, which of the following is the primary function of the flower?": {
        2: "پولی نیشن کے ذریعے ریپروڈکشن میں مدد کرنا",
    },
    "What is the primary function of plants roots?": {
        2: "پودے کو اینکر کرنا اور پانی اور معدنیات کو جذب کرنا",
    },
    "What is TRUE about the optimum pH values of the following enzymes of digestive system?": {
        3: "پیپسین زیادہ pH پر کام کرتا ہے جبکہ ٹرپسن کم pH پر کام کرتا ہے۔",
    },
    "What is TRUE according to the induced fit model of enzyme action?": {
        0: "اینزائم کی ایکٹو سائٹ میں تبدیلی آتی ہے تاکہ سبسٹریٹ سے جڑ سکے۔",
    },
    "An enzyme works best at a pH of 7.4. It is placed in an acidic solution with a pH of 4.0. How will this affect the enzyme?": {
        0: "ایکٹو سائٹ میں تبدیلی آ جائے گی جس سے سبسٹریٹ کے ساتھ جڑنا کم ہو جائے گا۔",
    },
    "What happens when a non-competitive inhibitor binds to an enzyme?": {
        0: "یہ اینزائم کی شکل کو تبدیل کرتا ہے اور سبسٹریٹ کو روکتا ہے۔",
    },
    "Protein synthesis involves:": {
        1: "ایمائنو ایسڈز سے پروٹینز بنانا، جو سیل کی ساخت اور فعل کے لیے ضروری ہے۔",
    },
    "Which of the following is NOT a characteristic of the scientific method?": {
        3: "اس میں سختی سے ٹیسٹ کرنے کی ضرورت ہوتی ہے۔",
    },
    "In the fluid-mosaic model, the lipids and proteins can move:": {
        0: "پہلوؤں کی جانب (ایک طرف سے دوسری طرف)",
    },
}


def repair_wrapped_urdu(text: str) -> str:
    """Move a wrapped Urdu continuation from the front of the option to the end.

    Single-line Nastaleeq stays in native stream order. Only a leading or
    sentence-final continuation that was stored first is moved.
    """
    text = text.strip()
    if "۔" in text[:-1]:
        head, tail = text.split("۔", 1)
        tail = tail.strip()
        if len(tail) >= 8 and head.endswith(("ہے", "ہیں", "گی", "گا", "سکے")):
            return f"{tail} {head}۔"
    for prefix in ("ہوتے ہیں", "کرتے ہیں", "ہوتی ہے", "ہوتا ہے", "کرتا ہے", "کرتی ہے", "ہیں", "ہے"):
        if text.startswith(prefix) and len(text) > len(prefix) + 1 and text[len(prefix)] != " ":
            rest = text[len(prefix):].strip()
            if rest and rest != "ن":
                return f"{rest} {prefix}"
    for prefix in ("ہیں", "ہے"):
        idx = text.find(prefix)
        if idx > 0 and idx + len(prefix) < len(text) and text[idx + len(prefix)] not in " ۔،":
            before = text[:idx].strip()
            after = text[idx + len(prefix):].strip()
            if before and after:
                return f"{after} {before} {prefix}"
    return text


def join_urdu_option(runs: list[dict]) -> str:
    lines = urdu_visual_lines(runs)
    if len(lines) <= 1:
        return join_urdu(runs)
    parts = [join_urdu(line) for line in lines]
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


def cluster_urdu_stem(runs: list[dict]) -> list[list[dict]]:
    """Keep Nastaleeq marks on their baseline, and keep real wraps top to bottom.

    Marks such as ض, ش, and یت sit several points off the baseline. Sorting those
    marks into their own line splices them onto the start or end of the stem.
    """
    if not runs:
        return []
    baseline_y = sorted(run["y"] for run in runs)[len(runs) // 2]
    baseline = [run for run in runs if abs(run["y"] - baseline_y) <= 3.2 and run["text"].strip()]
    if len(baseline) >= 6:
        ordered_x = sorted(run["x"] for run in baseline)
        gaps = [(ordered_x[i + 1] - ordered_x[i], i) for i in range(len(ordered_x) - 1)]
        gap, index = max(gaps)
        if gap > 36 and index <= 3:
            cutoff = (ordered_x[index] + ordered_x[index + 1]) / 2
            left_runs = [run for run in runs if run["x"] < cutoff]
            # A lone noon can belong to the stem. Drop only a separated stray cluster.
            if len(left_runs) > 1 or any(run["text"].strip() in {"ٹ", "ئ"} for run in left_runs):
                runs = [run for run in runs if run["x"] >= cutoff]
    lines = cluster_lines(runs, 2.0)
    substantial: list[list[dict]] = []
    marks: list[list[dict]] = []
    for line in lines:
        letters = sum(len(run["text"].strip()) for run in line)
        text = "".join(run["text"] for run in line)
        # A wrapped continuation can be short, but it carries sentence punctuation.
        continuation = any(mark in text for mark in "؟۔:")
        if (letters >= 12 and len(line) >= 8) or continuation:
            substantial.append(line)
        else:
            marks.append(line)
    if not substantial:
        return [runs]
    body = max(substantial, key=len)
    baseline_y = sorted(run["y"] for run in body)[len(body) // 2]
    core = [run for run in body if abs(run["y"] - baseline_y) <= 2.5] or body
    left = min(run["x"] for run in core) - 8
    right = max(run["x"] for run in core) + 8
    for mark in marks:
        kept = [run for run in mark if left <= run["x"] <= right or run["text"].strip() == "ن"]
        if not kept:
            continue
        mark_y = sum(run["y"] for run in kept) / len(kept)
        mark_x = sum(run["x"] for run in kept) / len(kept)
        overlapping = [
            line
            for line in substantial
            if min(run["x"] for run in line) - 6 <= mark_x <= max(run["x"] for run in line) + 6
        ] or substantial
        owner = min(overlapping, key=lambda line: sum(run["y"] for run in line) / len(line))
        owner_y = sum(run["y"] for run in owner) / len(owner)
        if abs(owner_y - mark_y) <= 26:
            owner.extend(kept)
        else:
            substantial.append(kept)
    substantial.sort(key=lambda line: sum(run["y"] for run in line) / len(line))
    return substantial


def join_urdu_lines(runs: list[dict]) -> str:
    """Join wrapped Urdu lines from top to bottom.

    Each visual line is already in logical order. Reading the lower continuation
    line first prepends the end of the sentence, which is the wrap bug.
    """
    parts = [join_urdu(line) for line in cluster_urdu_stem(runs)]
    return re.sub(r"\s+", " ", " ".join(part for part in parts if part)).strip()


INVISIBLE = dict.fromkeys(map(ord, "\u0000\u200b\ufeff\u200c\u200e\u200f"), None)


def strip_invisible(text: str) -> str:
    return re.sub(r"\s+", " ", text.translate(INVISIBLE)).strip()


def join_urdu(runs: list[dict]) -> str:
    ordered = sorted(runs, key=lambda run: run["order"], reverse=True)
    # Latin acronyms inside the Urdu font are painted left to right. Stream reversal
    # flips those letters, so flip each Latin sequence back.
    fixed: list[dict] = []
    index = 0
    while index < len(ordered):
        if latinish(ordered[index]["text"]):
            end = index + 1
            while end < len(ordered) and latinish(ordered[end]["text"]):
                end += 1
            fixed.extend(reversed(ordered[index:end]))
            index = end
        else:
            fixed.append(ordered[index])
            index += 1
    text = "".join(run["text"] for run in fixed)
    text = text.replace("(", "\u0001").replace(")", "(").replace("\u0001", ")")
    text = re.sub(r"\s+", " ", text).strip()
    return text


def answer_key(pdf: Path, expected: int) -> dict[int, str]:
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    tail = text.rsplit("Answer Key", 1)[-1] if "Answer Key" in text else text[-2500:]
    def collect(source: str) -> dict[int, str]:
        found: dict[int, str] = {}
        for num, letter in re.findall(r"(?<!\d)(\d{1,3})\s*([A-D])\b", source):
            value = int(num)
            if 1 <= value <= expected:
                found[value] = letter
        return found

    found = collect(tail)
    if len(found) < expected:
        found = collect(text)
    missing = [n for n in range(1, expected + 1) if n not in found]
    if missing:
        raise SystemExit(f"{pdf.name}: answer key missing {missing[:12]} (have {len(found)})")
    return {n: found[n] for n in range(1, expected + 1)}


def latin_lines(runs: list[dict]) -> list[dict]:
    latin = [run for run in runs if not run["urdu"]]
    lines = []
    for line in cluster_lines(latin, 3.4):
        text = join_latin(line)
        if not text:
            continue
        lines.append(
            {
                "y": sum(run["y"] for run in line) / len(line),
                "text": text,
                "runs": line,
            }
        )
    return lines


def joined_number(runs: list[dict], side: str) -> str | None:
    digits = [
        run
        for run in runs
        if ("Bold" in str(run["font"]) or run["font"] == "F16")
        and re.fullmatch(r"\d{1,3}", run["text"].strip())
        and ((side == "left" and run["x"] < 46) or (side == "right" and run["x"] > 540))
    ]
    if not digits:
        return None
    digits.sort(key=lambda run: run["x"])
    return "".join(run["text"].strip() for run in digits)


def question_starts(lines: list[dict]) -> list[dict]:
    starts = []
    for line in lines:
        left = joined_number(line["runs"], "left")
        right = joined_number(line["runs"], "right")
        if left and right and left == right and left.isdigit():
            starts.append({"n": int(left), "y": line["y"], "line": line})
    return starts


def column_bounds(letter_runs: list[dict]) -> list[tuple[float, float]]:
    letters = sorted(
        [run for run in letter_runs if run["text"] in LETTERS and ("Bold" in str(run["font"]) or run["font"] == "F16")],
        key=lambda run: run["x"],
    )
    picked = []
    for letter in LETTERS:
        match = next((run for run in letters if run["text"] == letter and run not in picked), None)
        if match:
            picked.append(match)
    if len(picked) != 4:
        xs = [0, 200, 400, 600, 820]
        return list(zip(xs, xs[1:]))
    edges = [picked[0]["x"] - 12]
    for right in picked[1:]:
        edges.append(right["x"] - 8)
    edges.append(picked[-1]["x"] + 220)
    return list(zip(edges, edges[1:]))


def in_column(run: dict, bounds: tuple[float, float]) -> bool:
    return bounds[0] <= run["x"] < bounds[1]


def clean_english(text: str) -> str:
    # Keep leading numbers. Options such as "1 million" and "2 chromosomes"
    # are answer text, not question numbers.
    return re.sub(r"\s+", " ", text).strip()


def pymupdf_latin_runs(page: pymupdf.Page) -> list[dict]:
    """Chemical formulas are Type3 glyphs. PyMuPDF joins each formula into one word."""
    runs = []
    order = 0
    for word in page.get_text("words"):
        text = word[4]
        if not text or not re.search(r"[A-Za-z0-9]", text):
            continue
        # Formula words contain both letters and digits, or are short chemistry tokens.
        if not re.search(r"\d", text):
            continue
        if not re.search(r"[A-Za-z]", text) and not re.fullmatch(r"\d{2,4}", text):
            continue
        runs.append(
            {
                "x": word[0],
                "y": word[1],
                "text": text,
                "font": "TYPE3",
                "urdu": False,
                "order": order,
            }
        )
        order += 1
    return runs


def page_y_anchors(content_runs: list[dict], page: pymupdf.Page) -> list[tuple[float, float]]:
    """Return (pymupdf_y, content_y - pymupdf_y) for question numbers on this page."""
    words = page.get_text("words")
    digits = [
        run
        for run in content_runs
        if not run["urdu"] and run["font"] == "F16" and re.fullmatch(r"\d", run["text"]) and run["x"] < 46
    ]
    digits.sort(key=lambda run: (run["y"], run["x"]))
    groups: list[list[dict]] = []
    for run in digits:
        if groups and abs(run["y"] - groups[-1][0]["y"]) < 2 and run["x"] - groups[-1][-1]["x"] < 16:
            groups[-1].append(run)
        else:
            groups.append([run])
    anchors = []
    for group in groups:
        label = "".join(run["text"] for run in group)
        matches = [word for word in words if word[4] == label and word[0] < 46]
        if matches:
            anchors.append((matches[0][1], group[0]["y"] - matches[0][1]))
    return anchors


def offset_for(anchors: list[tuple[float, float]], mu_y: float) -> float:
    if not anchors:
        return 0.0
    nearest = min(anchors, key=lambda item: abs(item[0] - mu_y))
    return nearest[1]


def extract_chapter(number: int, pdf: Path | None = None, expected: int | None = None) -> dict:
    pdf = pdf or (PDF_DIR / f"ch{number}.pdf")
    expected = expected or EXPECTED.get(number) or 0
    if expected < 1:
        raise SystemExit(3)
    key = answer_key(pdf, expected)
    doc = pymupdf.open(pdf)
    maps = font_maps(doc)
    questions: dict[int, dict] = {}
    problems: list[str] = []

    for page_index, page in enumerate(doc):
        runs = extract_runs(doc, page, maps)
        content_starts = question_starts(latin_lines(runs))
        anchors = page_y_anchors(runs, page)
        latin_runs = [run for run in runs if not run["urdu"]]
        formula_runs = []
        for span in pymupdf_latin_runs(page):
            formula_runs.append(
                {
                    "x": span["x"],
                    "y": span["y"] + offset_for(anchors, span["y"]),
                    "text": span["text"],
                    "font": "TYPE3",
                    "urdu": False,
                    "order": 100000 + span["order"],
                }
            )
        content_latin = list(latin_runs)
        latin_runs.extend(span for span in formula_runs if not formula_already_extracted(span, content_latin))
        lines = latin_lines([run for run in latin_runs if run["font"] != "TYPE3"])
        starts = question_starts(lines)
        urdu_runs = [run for run in runs if run["urdu"]]
        for index, start in enumerate(starts):
            n = start["n"]
            y0 = start["y"] - 4
            y1 = starts[index + 1]["y"] - 2 if index + 1 < len(starts) else start["y"] + 78
            band_latin = [run for run in latin_runs if y0 <= run["y"] < y1]
            band_urdu = [run for run in urdu_runs if y0 - 8 <= run["y"] < y1]
            letter_runs = [
                run
                for run in band_latin
                if run["text"] in LETTERS and ("Bold" in str(run["font"]) or run["font"] == "F16") and run["y"] > start["y"] + 6
            ]
            if len(letter_runs) < 4:
                problems.append(f"ch{number} q{n} page {page_index+1}: found {len(letter_runs)} option letters")
                continue
            letter_y = min(run["y"] for run in letter_runs)
            bounds = column_bounds(letter_runs)
            letters_sorted = sorted(letter_runs, key=lambda run: run["x"])[:4]
            mid_edges = [letters_sorted[0]["x"] - 12]
            for left, right in zip(letters_sorted, letters_sorted[1:]):
                mid_edges.append((left["x"] + right["x"]) / 2)
            mid_edges.append(letters_sorted[-1]["x"] + 220)
            midpoint_bounds = list(zip(mid_edges, mid_edges[1:]))
            next_y = starts[index + 1]["y"] if index + 1 < len(starts) else letter_y + 42
            # Option rows can wrap onto two lines. A fixed window above A–D
            # drops the first option line into the stem. Classify by column span.
            content_runs = [
                run
                for run in band_latin
                if start["y"] - 2 <= run["y"] <= letter_y + 10
                and run["font"] != "F17"
                and not (run["text"] in LETTERS and ("Bold" in str(run["font"]) or run["font"] == "F16"))
                and not (
                    ("Bold" in str(run["font"]) or run["font"] == "F16")
                    and re.fullmatch(r"\d{1,3}", run["text"].strip())
                    and (run["x"] < 46 or run["x"] > 500)
                )
            ]
            clustered = cluster_lines(content_runs, 3.6)
            stem_latin = []
            option_line_runs = []
            stem_closed = False
            for line in clustered:
                line_y = sum(run["y"] for run in line) / len(line)
                if line_y <= start["y"] + 6:
                    stem_latin.extend(run for run in line if run["x"] < 500)
                    stem_text = re.sub(rf"(?:^{n}|\s+{n}$)", "", clean_english(join_latin(line))).strip()
                    stem_text = re.sub(r"\s+100$", "", stem_text).strip()
                    stem_text = re.sub(r"\s+C°37$", "", stem_text).strip()
                    if re.search(r"[?:.]\s*$", stem_text):
                        stem_closed = True
                    continue
                if line_y > letter_y + 10:
                    continue
                if not stem_closed:
                    stem_latin.extend(run for run in line if run["x"] < 500)
                    stem_text = re.sub(rf"(?:^{n}|\s+{n}$)", "", clean_english(join_latin([run for run in line if run["x"] < 500]))).strip()
                    stem_text = re.sub(r"\s+100$", "", stem_text).strip()
                    stem_text = re.sub(r"\s+C°37$", "", stem_text).strip()
                    if re.search(r"[?:.]\s*$", stem_text):
                        stem_closed = True
                    continue
                option_line_runs.extend(line)
            option_top = min((run["y"] for run in option_line_runs), default=letter_y)
            stem_lines = []
            for line in cluster_lines(stem_latin, 3.4):
                text = clean_english(join_latin(line))
                text = re.sub(rf"^{n}", "", text).strip()
                if text:
                    stem_lines.append(text)
            options_en = []
            options_ur = []
            urdu_option_bottom = min(next_y + 12, letter_y + 38)
            for col in bounds:
                option_latin = [
                    run
                    for run in option_line_runs
                    if in_column(run, midpoint_bounds[bounds.index(col)] if run["font"] == "TYPE3" else col)
                ]
                option_lines = []
                for line in cluster_lines(option_latin, 3.6):
                    text = join_latin(line)
                    if text:
                        option_lines.append(text)
                option_text = repair_formula_option(clean_english(" ".join(option_lines)))
                parts = option_text.split()
                if len(parts) == 2 and parts[0] == parts[1]:
                    option_text = parts[0]
                elif option_text.endswith(option_text[: len(option_text) // 2]) and len(option_text) % 2 == 0:
                    half = option_text[: len(option_text) // 2]
                    if half and option_text == half + half:
                        option_text = half
                options_en.append(option_text)
                option_urdu = [
                    run
                    for run in urdu_runs
                    if letter_y + 1 <= run["y"] <= urdu_option_bottom
                    and in_column(run, col)
                    and not (run["x"] > 390 and run["y"] >= next_y - 2)
                ]
                option_urdu.extend(
                    run
                    for run in latin_runs
                    if run["font"] == "F17"
                    and run["text"] == "←"
                    and letter_y + 1 <= run["y"] <= urdu_option_bottom
                    and in_column(run, col)
                )
                urdu_option = repair_wrapped_urdu(join_urdu(option_urdu))
                options_ur.append(urdu_option)
            for index_opt, urdu_option in enumerate(options_ur):
                english_option = options_en[index_opt]
                if (
                    re.fullmatch(r"\d{4}", english_option or "")
                    and re.fullmatch(r"\d{4}", urdu_option or "")
                    and english_option != urdu_option
                ):
                    combined = f"{english_option} / {urdu_option}"
                    options_en[index_opt] = combined
                    options_ur[index_opt] = combined
                elif not urdu_option and english_option:
                    options_ur[index_opt] = english_option
            stem_urdu_runs = [
                run
                for run in urdu_runs
                if start["y"] - 8 <= run["y"] < option_top - 1
                and run["x"] > 280
                and not (
                    run["y"] < start["y"] - 4.5
                    and run["text"].strip() in {"ن", "ٹ", "ئ"}
                    and run["x"] > 480
                )
            ]
            stem_en = clean_english(" ".join(stem_lines))
            stem_en = re.sub(rf"^{n}", "", stem_en).strip()
            stem_en = re.sub(rf"\s+{n}$", "", stem_en).strip()
            stem_en = re.sub(r"\s+100$", "", stem_en).strip()
            stem_en = re.sub(r"\s+C°37$", "", stem_en).strip()
            stem_en = re.sub(r"\s+3N\(\s*$", "", stem_en).strip()
            stem_en = stem_en.replace("ABCD", " ")
            stem_en = re.sub(r"\s+", " ", stem_en).strip()
            words = stem_en.split()
            for size in range(1, min(6, len(words) // 2) + 1):
                if words[-size:] == words[-2 * size : -size]:
                    words = words[:-size]
                    break
            stem_en = " ".join(words)
            if stem_en.startswith("lf "):
                stem_en = "If " + stem_en[3:]
            stem_en = stem_en.replace("Th3-carbone 3-carbon", "The 3-carbon")
            stem_en = stem_en.replace("The are supported", "They are supported")
            options_en = [opt.replace("The are supported", "They are supported") for opt in options_en]
            stem_ur = clean_urdu_stem(join_urdu_lines(stem_urdu_runs)).replace("?", "؟")
            stem_ur = re.sub(r"([:؟])(?:نٹ|ٹٹ|ئن)$", r"\1", stem_ur)
            if "؟" not in stem_ur:
                extra = [
                    run
                    for run in latin_runs
                    if run["text"].strip() == "?"
                    and start["y"] - 8 <= run["y"] < option_top - 1
                    and 180 < run["x"] < 320
                ]
                if extra:
                    stem_ur = clean_urdu_stem(join_urdu_lines([*stem_urdu_runs, *extra])).replace("?", "؟")
            if stem_ur.endswith("ہیں") and "کتنی اقسام" in stem_ur:
                stem_ur += "؟"
            options_en = [
                strip_invisible(re.sub(r"^1 (?=Active transport$)", "", opt))
                for opt in options_en
            ]
            options_ur = [strip_invisible(opt) for opt in options_ur]
            for index_opt, fixed in URDU_OPTION_FIXES.get(stem_en, {}).items():
                if index_opt < len(options_ur):
                    options_ur[index_opt] = fixed
            questions[n] = {
                "number": n,
                "stemEn": strip_invisible(stem_en),
                "stemUr": strip_invisible(stem_ur),
                "optionsEn": options_en,
                "optionsUr": options_ur,
                "answer": key[n],
                "page": page_index + 1,
            }

    ordered = []
    for n in range(1, expected + 1):
        item = questions.get(n)
        if not item:
            problems.append(f"ch{number} q{n}: missing")
            continue
        if not item["stemEn"] or not item["stemUr"]:
            problems.append(f"ch{number} q{n}: empty stem en={item['stemEn']!r} ur={item['stemUr']!r}")
        if len(item["optionsEn"]) != 4 or any(not opt for opt in item["optionsEn"]):
            problems.append(f"ch{number} q{n}: english options {item['optionsEn']}")
        urdu_present = any(item["optionsUr"])
        if urdu_present and (len(item["optionsUr"]) != 4 or any(not opt for opt in item["optionsUr"])):
            problems.append(f"ch{number} q{n}: urdu options {item['optionsUr']}")
        if item["answer"] not in LETTERS:
            problems.append(f"ch{number} q{n}: bad answer {item['answer']}")
        ordered.append(item)
    return {
        "chapter": number,
        "slug": CHAPTERS.get(number, "upload"),
        "pdf": str(pdf),
        "expected": expected,
        "count": len(ordered),
        "questions": ordered,
        "problems": problems,
    }


def looks_like_table_pdf(pdf: Path) -> bool:
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    letters = len(re.findall(r"(?m)^\s*[A-D]\s*$", text))
    if "ADNAN SHEERAZ" in text.upper() and letters >= 16:
        return True
    return "Answer Key" in text and letters >= 16


def expected_from_key(pdf: Path) -> int:
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    tail = text.rsplit("Answer Key", 1)[-1] if "Answer Key" in text else text[-2500:]
    numbers = [int(num) for num, _letter in re.findall(r"(?<!\d)(\d{1,3})\s*([A-D])\b", tail)]
    if len(numbers) < 4:
        numbers = [int(num) for num, _letter in re.findall(r"(?<!\d)(\d{1,3})\s*([A-D])\b", text)]
    return max(numbers) if numbers else 0


def _sanitize_text(value: str) -> str:
    cleaned = []
    for char in value:
        code = ord(char)
        if 0xD800 <= code <= 0xDFFF or code in (0x200B, 0xFEFF):
            continue
        cleaned.append(char)
    return "".join(cleaned)


def _sanitize_obj(value):
    if isinstance(value, str):
        return _sanitize_text(value)
    if isinstance(value, list):
        return [_sanitize_obj(item) for item in value]
    if isinstance(value, dict):
        return {key: _sanitize_obj(item) for key, item in value.items()}
    return value


def _dump_json(payload: dict) -> None:
    text = json.dumps(_sanitize_obj(payload), ensure_ascii=False)
    sys.stdout.buffer.write(text.encode("utf-8"))


def emit_uploaded_pdf(pdf: Path) -> None:
    doc = pymupdf.open(pdf)
    text = "\n".join(page.get_text() for page in doc)
    biology = bool(re.search(r"9\s*\(\s*Biology\s*\)", text, flags=re.I))
    if biology:
        if not looks_like_table_pdf(pdf):
            raise SystemExit(3)
        expected = expected_from_key(pdf)
        if expected < 4:
            raise SystemExit(3)
        chapter = extract_chapter(0, pdf=pdf, expected=expected)
        if chapter["count"] < 4:
            raise SystemExit(3)
        _dump_json(
            {
                "engine": "biology-table",
                "pageCount": doc.page_count,
                "questions": chapter["questions"],
                "problems": chapter["problems"],
                "headerText": "\n".join(text.splitlines()[:40]),
            }
        )
        return

    import importlib.util

    layout_path = Path(__file__).with_name("extract-adnan-layout.py")
    spec = importlib.util.spec_from_file_location("extract_adnan_layout", layout_path)
    layout = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(layout)

    if not layout.looks_like_adnan(pdf) and not looks_like_table_pdf(pdf):
        raise SystemExit(3)
    parsed = layout.extract_layout_pdf(pdf)
    if len(parsed.get("questions") or []) < 1:
        raise SystemExit(3)
    _dump_json(
        {
            "engine": parsed.get("engine") or "adnan-layout",
            "pageCount": parsed.get("pageCount") or doc.page_count,
            "questions": parsed["questions"],
            "problems": parsed.get("problems") or [],
            "headerText": parsed.get("headerText") or "",
        }
    )


def main() -> None:
    if len(sys.argv) >= 3 and sys.argv[1] == "--pdf":
        emit_uploaded_pdf(Path(sys.argv[2]))
        return
    if not PDF_DIR.is_dir():
        raise SystemExit(f"Missing {PDF_DIR}")
    chapters = [extract_chapter(n) for n in range(1, 11)]
    problems = [problem for chapter in chapters for problem in chapter["problems"]]
    payload = {
        "source": "Adnan Sheeraz Test System 9 (Biology)",
        "subject": "Biology",
        "grade": "9",
        "curriculum": "ptb",
        "total": sum(chapter["count"] for chapter in chapters),
        "chapters": [
            {k: v for k, v in chapter.items() if k != "problems"} for chapter in chapters
        ],
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(_sanitize_obj(payload), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    for chapter in chapters:
        print(
            f"ch{chapter['chapter']} {chapter['slug']}: {chapter['count']}/{chapter['expected']} "
            f"problems {len(chapter['problems'])}"
        )
    print(f"total {payload['total']} problems {len(problems)}")
    for problem in problems[:40]:
        print(" -", problem)
    if chapters[0]["questions"]:
        sample = chapters[0]["questions"][0]
        print("SAMPLE q1", json.dumps(sample, ensure_ascii=False, indent=2))
        sample5 = chapters[0]["questions"][4]
        print("SAMPLE q5", json.dumps(sample5, ensure_ascii=False, indent=2))
    if problems:
        sys.exit(2)


if __name__ == "__main__":
    main()
