import { createGeminiProvider } from "@/lib/smart-import/adapters/gemini";
import { createLocalProvider } from "@/lib/smart-import/adapters/local";
import { createOpenAiProvider } from "@/lib/smart-import/adapters/openai";
import type { OcrAiProvider } from "@/lib/smart-import/provider";
import type { FetchLike } from "@/lib/smart-import/http";

export const SMART_IMPORT_OCR_PROVIDERS = ["gemini", "openai", "local_tesseract", "local_paddle"] as const;
export type SmartImportOcrProviderName = (typeof SMART_IMPORT_OCR_PROVIDERS)[number];

export function selectedProviderName(raw = process.env.SMART_IMPORT_OCR_PROVIDER): SmartImportOcrProviderName {
  const value = (raw ?? "local_tesseract").trim().toLowerCase();
  if (value === "gemini" || value === "openai" || value === "local_paddle" || value === "local_tesseract") {
    return value;
  }
  return "local_tesseract";
}

export function createOcrAiProvider(
  name: SmartImportOcrProviderName = selectedProviderName(),
  opts?: { fetchImpl?: FetchLike; apiKey?: string },
): OcrAiProvider {
  if (name === "gemini") return createGeminiProvider(opts);
  if (name === "openai") return createOpenAiProvider(opts);
  if (name === "local_paddle") return createLocalProvider("paddle");
  return createLocalProvider("tesseract");
}

export function getOcrAiProvider(): OcrAiProvider {
  return createOcrAiProvider(selectedProviderName());
}

export function listRegisteredProviders(opts?: { fetchImpl?: FetchLike; geminiKey?: string; openaiKey?: string }): OcrAiProvider[] {
  return [
    createLocalProvider("tesseract"),
    createLocalProvider("paddle"),
    createGeminiProvider({ fetchImpl: opts?.fetchImpl, apiKey: opts?.geminiKey }),
    createOpenAiProvider({ fetchImpl: opts?.fetchImpl, apiKey: opts?.openaiKey }),
  ];
}
