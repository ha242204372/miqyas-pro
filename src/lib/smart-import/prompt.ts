export const SMART_IMPORT_SYSTEM_PROMPT = `You extract English 4-option MCQs from one exam page image.
Return JSON only. Do not invent questions that are not visible.
Each question must have options A-D. If the answer key is missing, set correctOptionIndex to null and include "Answer key missing" in extractorReasons.
If the page is blank, set pageClassification to "blank" and drafts to [].
If the page only contains a watermark or specimen stamp, set pageClassification to "watermark_only" and drafts to [].
If the page is unreadable, set pageClassification to "unreadable".
If Arabic-script letters are more than 30% of the text, set detectedLanguage to "ur" or "ar" and add "Urdu/Arabic questions are coming in v1.5 — v1 imports English MCQs only".
confidence is 0..100.`;

export const GEMINI_PAGE_PROMPT = `${SMART_IMPORT_SYSTEM_PROMPT}
Bounding boxes use Gemini native box_2d: [ymin, xmin, ymax, xmax] integers on a 0-1000 scale covering the full question block.`;

export const OPENAI_PAGE_PROMPT = `${SMART_IMPORT_SYSTEM_PROMPT}
Bounding boxes use bboxNorm: [x0, y0, x1, y1] floats in 0..1 covering the full question block.`;

export const EXTRACT_PAGE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["pageClassification", "rawText", "drafts", "warnings"],
  properties: {
    pageClassification: { type: "string", enum: ["questions_found", "watermark_only", "blank", "unreadable"] },
    rawText: { type: "string" },
    warnings: { type: "array", items: { type: "string" } },
    drafts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "questionNumber",
          "stemEn",
          "optionsEn",
          "correctOptionIndex",
          "confidence",
          "bboxNorm",
          "detectedLanguage",
          "detectedQuestionType",
          "extractorReasons",
        ],
        properties: {
          questionNumber: { type: ["integer", "null"] },
          stemEn: { type: "string" },
          optionsEn: { type: "array", minItems: 4, maxItems: 4, items: { type: "string" } },
          correctOptionIndex: { type: ["integer", "null"] },
          confidence: { type: "number" },
          bboxNorm: { type: ["array", "null"], items: { type: "number" } },
          detectedLanguage: { type: "string", enum: ["en", "ur", "ar", "mixed", "unknown"] },
          detectedQuestionType: { type: "string", enum: ["mcq", "short", "long", "unknown"] },
          extractorReasons: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;
