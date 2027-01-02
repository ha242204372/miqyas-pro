import { fillCost, typicalPageUsd } from "@/lib/smart-import/cost-rates";
import {
  assertBudget,
  mapHttpStatus,
  parseJsonObject,
  readServerKey,
  type FetchLike,
} from "@/lib/smart-import/http";
import { EXTRACT_PAGE_JSON_SCHEMA, GEMINI_PAGE_PROMPT } from "@/lib/smart-import/prompt";
import type { ExtractPageInput, ExtractPageResult, OcrAiProvider } from "@/lib/smart-import/provider";
import { ProviderError, abortSignalForTimeout, mapAbortToTimeout } from "@/lib/smart-import/provider";
import { assertExtractPageResult, coerceDraft, geminiBoxToNorm, normalizeBbox } from "@/lib/smart-import/result";

const MODEL = "gemini-2.5-flash";
const ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

export function createGeminiProvider(opts?: { fetchImpl?: FetchLike; apiKey?: string }): OcrAiProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  return {
    id: MODEL,
    isLocal: false,
    async healthCheck() {
      const key = opts?.apiKey ?? readServerKey("GEMINI_API_KEY");
      if (!key) return { ok: false, detail: "GEMINI_API_KEY is not set." };
      return { ok: true, detail: "GEMINI_API_KEY is present. Live calls stay disabled until the owner approves a key." };
    },
    async extractPage(input: ExtractPageInput): Promise<ExtractPageResult> {
      if (!input.imageBytes?.length) throw new ProviderError("BAD_IMAGE", false, "Image bytes are empty.");
      const key = opts?.apiKey ?? readServerKey("GEMINI_API_KEY");
      if (!key) throw new ProviderError("AUTH_ERROR", false, "GEMINI_API_KEY is not set.");
      assertBudget(MODEL, typicalPageUsd(MODEL));

      const started = Date.now();
      const signal = abortSignalForTimeout(input.timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key,
          },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: GEMINI_PAGE_PROMPT }] },
            contents: [
              {
                role: "user",
                parts: [
                  { text: `Extract MCQs from page ${input.pageNumber}. Subject hint: ${input.subjectHint ?? "unknown"}.` },
                  { inlineData: { mimeType: input.mimeType, data: Buffer.from(input.imageBytes).toString("base64") } },
                ],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
              responseSchema: EXTRACT_PAGE_JSON_SCHEMA,
            },
          }),
        });
      } catch (err) {
        mapAbortToTimeout(err);
      }

      const bodyText = await response!.text();
      if (!response!.ok) throw mapHttpStatus(response!.status, bodyText);

      let envelope: Record<string, unknown>;
      try {
        envelope = JSON.parse(bodyText) as Record<string, unknown>;
      } catch {
        throw new ProviderError("PROVIDER_DOWN", true, "Gemini returned non-JSON.");
      }

      const candidates = envelope.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
      const text = candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
      if (!text) throw new ProviderError("PROVIDER_DOWN", true, "Gemini returned an empty candidate.");
      const parsed = parseJsonObject(text);
      const usage = (envelope.usageMetadata ?? {}) as { promptTokenCount?: number; candidatesTokenCount?: number };
      const draftsRaw = Array.isArray(parsed.drafts) ? parsed.drafts : [];
      const result: ExtractPageResult = {
        pageClassification: parsed.pageClassification as ExtractPageResult["pageClassification"],
        rawText: String(parsed.rawText ?? ""),
        drafts: draftsRaw.map((item) => {
          const row = (item ?? {}) as Record<string, unknown>;
          const bbox = geminiBoxToNorm(row.box_2d) ?? normalizeBbox(row.bboxNorm);
          return coerceDraft(row, bbox, Number(row.confidence ?? 0));
        }),
        cost: fillCost(MODEL, Number(usage.promptTokenCount ?? 0), Number(usage.candidatesTokenCount ?? 0), Date.now() - started),
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map((item) => String(item)) : [],
      };
      assertExtractPageResult(result);
      return result;
    },
  };
}
