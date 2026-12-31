import { bidiOrderDiffers } from "@/lib/ingest/bidi-repair";
import { contentGateReasons } from "@/lib/ingest/content-validate";
import type { GlyphFlags, IngestQuestion } from "@/lib/ingest/types";

const LETTERS = ["A", "B", "C", "D"] as const;
const SUPER = /[⁰¹²³⁴⁵⁶⁷⁸⁹]/;
const SUB = /[₀₁₂₃₄₅₆₇₈₉]/;

export type GateInput = Pick<
  IngestQuestion,
  "stemEn" | "stemUr" | "optionsEn" | "optionsUr" | "correctOptionIndex" | "glyphs" | "extractorReasons"
>;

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
  const reasons: string[] = [...contentGateReasons(row)];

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
