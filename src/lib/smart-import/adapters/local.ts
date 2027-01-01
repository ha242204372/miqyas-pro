import { fillCost, type CostProviderId } from "@/lib/smart-import/cost-rates";
import { runSmartImportWorker, workerErrorToProvider } from "@/lib/smart-import/python-worker";
import type { ExtractPageInput, ExtractPageResult, OcrAiProvider } from "@/lib/smart-import/provider";
import { ProviderError } from "@/lib/smart-import/provider";
import { assertExtractPageResult, coerceDraft, normalizeBbox } from "@/lib/smart-import/result";

function asDrafts(raw: unknown, ocrConfidence: number) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const row = (item ?? {}) as Record<string, unknown>;
    return coerceDraft(row, normalizeBbox(row.bboxNorm), ocrConfidence);
  });
}

export function createLocalProvider(engine: "tesseract" | "paddle"): OcrAiProvider {
  const id: CostProviderId = engine === "paddle" ? "local_paddle" : "local_tesseract";
  return {
    id,
    isLocal: true,
    async healthCheck() {
      try {
        const response = await runSmartImportWorker({ op: "health", engine }, 8_000);
        return { ok: Boolean(response.ok), detail: String(response.detail ?? "") };
      } catch (err) {
        return { ok: false, detail: err instanceof Error ? err.message : "Local OCR health check failed." };
      }
    },
    async extractPage(input: ExtractPageInput): Promise<ExtractPageResult> {
      if (!input.imageBytes?.length) {
        throw new ProviderError("BAD_IMAGE", false, "Image bytes are empty.");
      }
      const started = Date.now();
      const response = await runSmartImportWorker(
        {
          op: "extract",
          engine,
          mimeType: input.mimeType,
          imageBase64: Buffer.from(input.imageBytes).toString("base64"),
        },
        input.timeoutMs,
      );
      if (!response.ok) throw workerErrorToProvider(response);
      const ocrConfidence = Number(response.ocrConfidence ?? 0);
      const result: ExtractPageResult = {
        pageClassification: response.pageClassification as ExtractPageResult["pageClassification"],
        rawText: String(response.rawText ?? ""),
        drafts: asDrafts(response.drafts, ocrConfidence),
        cost: fillCost(id, 0, 0, Date.now() - started),
        warnings: Array.isArray(response.warnings) ? response.warnings.map((item) => String(item)) : [],
      };
      assertExtractPageResult(result);
      return result;
    },
  };
}
