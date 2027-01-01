export type NormalizedBBox = [number, number, number, number]; // [x0, y0, x1, y1] in 0..1

export interface ExtractPageInput {
  jobId: string;
  fileId: string;
  pageNumber: number; // 1-based
  imageBytes: Uint8Array; // PNG/JPEG, <= 2048px long edge, EXIF-oriented
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  language: "en"; // v1 fixed to "en"; v1.5 adds "ur" | "bi"
  questionType: "mcq"; // v1 fixed to "mcq"
  subjectHint?: string; // e.g. "Physics", "Biology"
  timeoutMs: number; // default 25_000 per page
}

export interface ExtractedMcqDraft {
  questionNumber: number | null;
  stemEn: string;
  optionsEn: [string, string, string, string];
  correctOptionIndex: 0 | 1 | 2 | 3 | null;
  confidence: number; // 0..100
  bboxNorm: NormalizedBBox | null;
  detectedLanguage: "en" | "ur" | "ar" | "mixed" | "unknown";
  detectedQuestionType: "mcq" | "short" | "long" | "unknown";
  extractorReasons: string[]; // e.g. ["Answer key missing", "Option C blurred"]
}

export interface ExtractionCost {
  provider: string; // e.g. "gemini-2.5-flash" | "gpt-4o-mini" | "local_paddle"
  inputTokens: number;
  outputTokens: number;
  estimatedUsd: number; // 6 decimal precision
  latencyMs: number;
}

export interface ExtractPageResult {
  pageClassification: "questions_found" | "watermark_only" | "blank" | "unreadable";
  rawText: string;
  drafts: ExtractedMcqDraft[];
  cost: ExtractionCost;
  warnings: string[];
}

export interface OcrAiProvider {
  readonly id: string;
  readonly isLocal: boolean;
  healthCheck(): Promise<{ ok: boolean; detail?: string }>;
  extractPage(input: ExtractPageInput): Promise<ExtractPageResult>;
}

export const PROVIDER_ERROR_CODES = [
  "RATE_LIMITED",
  "TIMEOUT",
  "AUTH_ERROR",
  "BAD_IMAGE",
  "PROVIDER_DOWN",
  "BUDGET_EXCEEDED",
] as const;

export type ProviderErrorCode = (typeof PROVIDER_ERROR_CODES)[number];

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly retryable: boolean;

  constructor(code: ProviderErrorCode, retryable: boolean, message: string) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.retryable = retryable;
  }
}

export function isProviderError(err: unknown): err is ProviderError {
  return err instanceof ProviderError;
}

export function abortSignalForTimeout(timeoutMs: number): AbortSignal {
  const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 25_000;
  return AbortSignal.timeout(ms);
}

export function throwIfAborted(signal: AbortSignal, message = "OCR provider timed out.") {
  if (signal.aborted) {
    throw new ProviderError("TIMEOUT", true, message);
  }
}

export function mapAbortToTimeout(err: unknown): never {
  if (err instanceof ProviderError) throw err;
  const name = err instanceof Error ? err.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    throw new ProviderError("TIMEOUT", true, "OCR provider timed out.");
  }
  throw err instanceof Error ? err : new Error(String(err));
}

/** Kept so the Phase 1 extract path can stay on no_text_layer until OCR is wired. */
export const NO_TEXT_LAYER_STATUS = "no_text_layer";

export const pendingOcrProvider: OcrAiProvider = {
  id: "pending",
  isLocal: true,
  async healthCheck() {
    return { ok: false, detail: "OCR is not wired yet. Scanned pages stay on the no_text_layer path." };
  },
  async extractPage() {
    return {
      pageClassification: "unreadable",
      rawText: "",
      drafts: [],
      cost: { provider: "pending", inputTokens: 0, outputTokens: 0, estimatedUsd: 0, latencyMs: 0 },
      warnings: [NO_TEXT_LAYER_STATUS],
    };
  },
};
