import { bidiOrderDiffers } from "@/lib/ingest/bidi-repair";
import type { GlyphFlags, IngestQuestion } from "@/lib/ingest/types";

const LETTERS = ["A", "B", "C", "D"] as const;
const SUPER = /[⁰¹²³⁴⁵⁶⁷⁸⁹]/;
const SUB = /[₀₁₂₃₄₅₆₇₈₉]/;

export type GateInput = Pick<
  IngestQuestion,
  "stemEn" | "stemUr" | "optionsEn" | "optionsUr" | "correctOptionIndex" | "glyphs" | "extractorReasons"
>;

function filled(options: string[]) {
  return options.map((item) => item.trim()).filter(Boolean);
}

function uniqueCount(options: string[], urdu: boolean) {
  const keys = filled(options).map((item) => {
    const trimmed = item.trim();
    if (urdu || /[=+\-−×÷/^√∠Δ°]|[0-9]/.test(trimmed)) return trimmed;
    return trimmed.toLowerCase();
  });
  return new Set(keys).size;
}

function blob(row: GateInput) {
  return [row.stemEn, row.stemUr, ...row.optionsEn, ...row.optionsUr].join("\n");
}

function readableExtractorReason(reason: string): string {
  const text = reason.toLowerCase();
  if (text.includes("identical urdu")) return "Urdu options identical";
  if (text.includes("identical")) return "options identical";
  if (text.includes("missing answer")) return "Answer key missing";
  if (text.includes("incomplete")) return "options incomplete";
  if (text.includes("empty")) return "empty stem or option";
  if (text.includes("header")) return "header leaked into the question";
  if (text.includes("log base")) return "Symbol lost: log base";
  if (text.includes("formula") || text.includes("superscript") || text.includes("subscript")) return "symbol lost";
  if (text.includes("reversed")) return "Urdu digits/operators reversed";
  return reason;
}

export function runRowGates(row: GateInput): string[] {
  const reasons: string[] = [];
  const enFilled = filled(row.optionsEn);
  const urFilled = filled(row.optionsUr);
  const englishOnly = Boolean(row.stemEn.trim()) && !row.stemUr.trim();
  const urduOnly = Boolean(row.stemUr.trim()) && !row.stemEn.trim();

  const optionsReady =
    (enFilled.length === 4 && uniqueCount(row.optionsEn, false) === 4) ||
    (urFilled.length === 4 && uniqueCount(row.optionsUr, true) === 4);
  if (!row.stemEn.trim() && !row.stemUr.trim() && !optionsReady) reasons.push("stem empty");

  if (englishOnly || enFilled.length > 0) {
    if (enFilled.length !== 4) {
      const missing = LETTERS.filter((_, index) => !row.optionsEn[index]?.trim());
      reasons.push(missing.length === 1 ? `English option ${missing[0]} empty` : "English options incomplete");
    } else if (uniqueCount(row.optionsEn, false) !== 4) {
      reasons.push("options identical");
    }
  }

  if (urduOnly || urFilled.length > 0) {
    if (urFilled.length !== 4) {
      const missing = LETTERS.filter((_, index) => !row.optionsUr[index]?.trim());
      reasons.push(missing.length === 1 ? `Urdu option ${missing[0]} empty` : "Urdu options incomplete");
    } else if (uniqueCount(row.optionsUr, true) !== 4) {
      reasons.push("Urdu options identical");
    }
  }

  if (!englishOnly && !urduOnly && enFilled.length > 0 && urFilled.length > 0 && enFilled.length !== urFilled.length) {
    reasons.push("English and Urdu option counts differ");
  }

  if (row.correctOptionIndex !== 0 && row.correctOptionIndex !== 1 && row.correctOptionIndex !== 2 && row.correctOptionIndex !== 3) {
    reasons.push("Answer key missing");
  }

  const glyphs: GlyphFlags = row.glyphs ?? {
    superscript: false,
    subscript: false,
    times: false,
    sqrt: false,
    logBase: false,
  };
  const text = blob(row);
  if (glyphs.superscript && !SUPER.test(text) && /(?:\^|×\s*10\s*-?\d|[A-Za-z]\^\d)/.test(text)) {
    reasons.push("symbol lost");
  }
  if (glyphs.subscript && !SUB.test(text) && /(?:[A-Z][a-z]?[0-9]|_[0-9])/.test(text)) {
    reasons.push("symbol lost");
  }
  if (glyphs.times && !/[×]/.test(text) && /(?:\d\s*[xX]\s*10|\d\s+10\d)/.test(text)) {
    reasons.push("symbol lost");
  }
  if (glyphs.sqrt && !text.includes("√") && /(?:sqrt|√)/i.test(row.stemEn) === false && /(?:\bsqrt\b|\broot of\b)/i.test(text)) {
    reasons.push("symbol lost");
  }
  if (
    glyphs.logBase &&
    /\blog[₀₁₂₃₄₅₆₇₈₉0-9]/i.test(row.stemEn) &&
    !/[₀₁₂₃₄₅₆₇₈₉]/.test(text) &&
    /\blog\d/i.test(text)
  ) {
    reasons.push("symbol lost");
  }
  if (glyphs.logBaseMissing) {
    reasons.push("Symbol lost: log base");
  }

  if (bidiOrderDiffers(row.stemEn, row.stemUr)) {
    reasons.push("Urdu digits/operators reversed");
  }
  for (let index = 0; index < 4; index += 1) {
    if (bidiOrderDiffers(row.optionsEn[index] ?? "", row.optionsUr[index] ?? "")) {
      reasons.push(`Urdu option ${LETTERS[index]} digits/operators reversed`);
    }
  }

  for (const reason of row.extractorReasons ?? []) {
    const readable = readableExtractorReason(reason);
    if (!reasons.includes(readable)) reasons.push(readable);
  }

  return [...new Set(reasons)];
}

export function letterIndex(letter: string): number | null {
  const upper = letter.trim().toUpperCase();
  const index = LETTERS.indexOf(upper as (typeof LETTERS)[number]);
  return index >= 0 ? index : null;
}
