/** Binding OCR contract from architecture §5.1. Local Tesseract lands with PR #23. */

export type NormalizedBBox = [number, number, number, number];

export interface ExtractPageInput {
  jobId: string;
  fileId: string;
  pageNumber: number;
  imageBytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  language: "en";
  questionType: "mcq";
  subjectHint?: string;
  timeoutMs: number;
}

export interface ExtractedMcqDraft {
  questionNumber: number | null;
  stemEn: string;
  optionsEn: [string, string, string, string];
  correctOptionIndex: 0 | 1 | 2 | 3 | null;
  confidence: number;
  bboxNorm: NormalizedBBox | null;
  detectedLanguage: "en" | "ur" | "ar" | "mixed" | "unknown";
  detectedQuestionType: "mcq" | "short" | "long" | "unknown";
  extractorReasons: string[];
}

export interface ExtractPageResult {
  pageClassification: "questions_found" | "watermark_only" | "blank" | "unreadable";
  rawText: string;
  drafts: ExtractedMcqDraft[];
  cost: {
    provider: string;
    inputTokens: number;
    outputTokens: number;
    estimatedUsd: number;
    latencyMs: number;
  };
  warnings: string[];
}

export interface OcrAiProvider {
  readonly id: string;
  readonly isLocal: boolean;
  healthCheck(): Promise<{ ok: boolean; detail?: string }>;
  extractPage(input: ExtractPageInput): Promise<ExtractPageResult>;
}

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
