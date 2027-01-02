import type {
  ExtractedMcqDraft,
  ExtractPageResult,
  NormalizedBBox,
} from "@/lib/smart-import/provider";
import { ProviderError } from "@/lib/smart-import/provider";

const LANGS = new Set(["en", "ur", "ar", "mixed", "unknown"]);
const QTYPES = new Set(["mcq", "short", "long", "unknown"]);
const CLASSES = new Set(["questions_found", "watermark_only", "blank", "unreadable"]);

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function normalizeBbox(raw: unknown): NormalizedBBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((item) => Number(item));
  if (nums.some((item) => !Number.isFinite(item))) return null;
  let [x0, y0, x1, y1] = nums;
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (y0 > y1) [y0, y1] = [y1, y0];
  return [clamp01(x0), clamp01(y0), clamp01(x1), clamp01(y1)];
}

/** Gemini native boxes are [ymin, xmin, ymax, xmax] on a 0-1000 scale. */
export function geminiBoxToNorm(raw: unknown): NormalizedBBox | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((item) => Number(item));
  if (nums.some((item) => !Number.isFinite(item))) return null;
  const [ymin, xmin, ymax, xmax] = nums;
  return normalizeBbox([xmin / 1000, ymin / 1000, xmax / 1000, ymax / 1000]);
}

export function fourOptions(raw: unknown): [string, string, string, string] {
  const list = Array.isArray(raw) ? raw.map((item) => String(item ?? "").trim()) : [];
  return [list[0] ?? "", list[1] ?? "", list[2] ?? "", list[3] ?? ""];
}

export function asAnswerIndex(raw: unknown): 0 | 1 | 2 | 3 | null {
  if (raw === 0 || raw === 1 || raw === 2 || raw === 3) return raw;
  if (typeof raw === "string" && /^[A-Da-d]$/.test(raw.trim())) {
    return (raw.trim().toUpperCase().charCodeAt(0) - 65) as 0 | 1 | 2 | 3;
  }
  return null;
}

export function schemaCompleteness(draft: Pick<ExtractedMcqDraft, "stemEn" | "optionsEn" | "correctOptionIndex">): number {
  let score = 0;
  if (draft.stemEn.trim()) score += 25;
  const filled = draft.optionsEn.filter((opt) => opt.trim());
  score += 10 * filled.length;
  if (filled.length === 4 && new Set(filled.map((opt) => opt.toLowerCase())).size === 4) score += 15;
  if (draft.correctOptionIndex !== null) score += 20;
  return Math.min(100, score);
}

export function combinedConfidence(ocrConfidence: number, draft: ExtractedMcqDraft): number {
  const schema = schemaCompleteness(draft);
  const ocr = Number.isFinite(ocrConfidence) ? ocrConfidence : 0;
  return Math.max(0, Math.min(100, Math.min(ocr, schema)));
}

export function coerceDraft(raw: Record<string, unknown>, bbox: NormalizedBBox | null, ocrConfidence: number): ExtractedMcqDraft {
  const optionsEn = fourOptions(raw.optionsEn ?? raw.options);
  const draft: ExtractedMcqDraft = {
    questionNumber: Number.isFinite(Number(raw.questionNumber)) ? Number(raw.questionNumber) : null,
    stemEn: String(raw.stemEn ?? raw.stem ?? "").trim(),
    optionsEn,
    correctOptionIndex: asAnswerIndex(raw.correctOptionIndex ?? raw.answer),
    confidence: 0,
    bboxNorm: bbox,
    detectedLanguage: LANGS.has(String(raw.detectedLanguage)) ? (raw.detectedLanguage as ExtractedMcqDraft["detectedLanguage"]) : "unknown",
    detectedQuestionType: QTYPES.has(String(raw.detectedQuestionType))
      ? (raw.detectedQuestionType as ExtractedMcqDraft["detectedQuestionType"])
      : "mcq",
    extractorReasons: Array.isArray(raw.extractorReasons) ? raw.extractorReasons.map((item) => String(item)) : [],
  };
  if (draft.correctOptionIndex === null && !draft.extractorReasons.includes("Answer key missing")) {
    draft.extractorReasons.push("Answer key missing");
  }
  const filled = optionsEn.filter(Boolean).length;
  if (filled < 4 && !draft.extractorReasons.some((reason) => /4-option MCQs/.test(reason))) {
    draft.extractorReasons.push("Only 4-option MCQs are supported in v1");
  }
  const reported = Number(raw.confidence);
  draft.confidence = Number.isFinite(reported)
    ? Math.max(0, Math.min(100, Math.min(reported, schemaCompleteness(draft))))
    : combinedConfidence(ocrConfidence, draft);
  return draft;
}

export function assertExtractPageResult(result: ExtractPageResult) {
  if (!CLASSES.has(result.pageClassification)) {
    throw new ProviderError("PROVIDER_DOWN", true, "Provider returned an unknown page classification.");
  }
  if (!Array.isArray(result.drafts) || !result.cost) {
    throw new ProviderError("PROVIDER_DOWN", true, "Provider returned an incomplete result.");
  }
}
