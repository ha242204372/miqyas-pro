import { fillCost, typicalPageUsd } from "@/lib/smart-import/cost-rates";
import {
  assertBudget,
  imageDataUrl,
  mapHttpStatus,
  parseJsonObject,
  readServerKey,
  type FetchLike,
} from "@/lib/smart-import/http";
import { EXTRACT_PAGE_JSON_SCHEMA, OPENAI_PAGE_PROMPT } from "@/lib/smart-import/prompt";
import type { ExtractPageInput, ExtractPageResult, OcrAiProvider } from "@/lib/smart-import/provider";
import { ProviderError, abortSignalForTimeout, mapAbortToTimeout } from "@/lib/smart-import/provider";
import { assertExtractPageResult, coerceDraft, normalizeBbox } from "@/lib/smart-import/result";

const MODEL = "gpt-4o-mini";
const ENDPOINT = "https://api.openai.com/v1/chat/completions";

export function createOpenAiProvider(opts?: { fetchImpl?: FetchLike; apiKey?: string }): OcrAiProvider {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  return {
    id: MODEL,
    isLocal: false,
    async healthCheck() {
      const key = opts?.apiKey ?? readServerKey("OPENAI_API_KEY");
      if (!key) return { ok: false, detail: "OPENAI_API_KEY is not set." };
      return { ok: true, detail: "OPENAI_API_KEY is present. Live calls stay disabled until the owner approves a key." };
    },
    async extractPage(input: ExtractPageInput): Promise<ExtractPageResult> {
      if (!input.imageBytes?.length) throw new ProviderError("BAD_IMAGE", false, "Image bytes are empty.");
      const key = opts?.apiKey ?? readServerKey("OPENAI_API_KEY");
      if (!key) throw new ProviderError("AUTH_ERROR", false, "OPENAI_API_KEY is not set.");
      assertBudget(MODEL, typicalPageUsd(MODEL));

      const started = Date.now();
      const signal = abortSignalForTimeout(input.timeoutMs);
      let response: Response;
      try {
        response = await fetchImpl(ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`,
          },
          signal,
          body: JSON.stringify({
            model: MODEL,
            temperature: 0,
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "smart_import_extract_page",
                strict: true,
                schema: EXTRACT_PAGE_JSON_SCHEMA,
              },
            },
            messages: [
              { role: "system", content: OPENAI_PAGE_PROMPT },
              {
                role: "user",
                content: [
                  { type: "text", text: `Extract MCQs from page ${input.pageNumber}. Subject hint: ${input.subjectHint ?? "unknown"}.` },
                  { type: "image_url", image_url: { url: imageDataUrl(input.mimeType, input.imageBytes) } },
                ],
              },
            ],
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
        throw new ProviderError("PROVIDER_DOWN", true, "OpenAI returned non-JSON.");
      }
      const choices = envelope.choices as Array<{ message?: { content?: string } }> | undefined;
      const text = choices?.[0]?.message?.content ?? "";
      if (!text) throw new ProviderError("PROVIDER_DOWN", true, "OpenAI returned an empty message.");
      const parsed = parseJsonObject(text);
      const usage = (envelope.usage ?? {}) as { prompt_tokens?: number; completion_tokens?: number };
      const draftsRaw = Array.isArray(parsed.drafts) ? parsed.drafts : [];
      const result: ExtractPageResult = {
        pageClassification: parsed.pageClassification as ExtractPageResult["pageClassification"],
        rawText: String(parsed.rawText ?? ""),
        drafts: draftsRaw.map((item) => {
          const row = (item ?? {}) as Record<string, unknown>;
          return coerceDraft(row, normalizeBbox(row.bboxNorm), Number(row.confidence ?? 0));
        }),
        cost: fillCost(MODEL, Number(usage.prompt_tokens ?? 0), Number(usage.completion_tokens ?? 0), Date.now() - started),
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map((item) => String(item)) : [],
      };
      assertExtractPageResult(result);
      return result;
    },
  };
}
