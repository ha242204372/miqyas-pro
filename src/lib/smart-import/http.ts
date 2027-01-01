import { ProviderError } from "@/lib/smart-import/provider";

export type FetchLike = typeof fetch;

export function mapHttpStatus(status: number, body: string): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError("AUTH_ERROR", false, "OCR provider rejected the API key.");
  }
  if (status === 429) {
    return new ProviderError("RATE_LIMITED", true, "OCR provider rate-limited the request.");
  }
  if (status === 408) {
    return new ProviderError("TIMEOUT", true, "OCR provider timed out.");
  }
  if (status === 400 || status === 413 || status === 415 || status === 422) {
    return new ProviderError("BAD_IMAGE", false, "OCR provider rejected the page image.");
  }
  if (status >= 500) {
    return new ProviderError("PROVIDER_DOWN", true, "OCR provider is unavailable.");
  }
  return new ProviderError("PROVIDER_DOWN", true, body.slice(0, 180) || `OCR provider HTTP ${status}`);
}

export function readServerKey(name: "GEMINI_API_KEY" | "OPENAI_API_KEY"): string {
  return (process.env[name] ?? "").trim();
}

export function assertBudget(provider: "gemini-2.5-flash" | "gpt-4o-mini", estimatedUsd: number) {
  const raw = process.env.SMART_IMPORT_PAGE_BUDGET_USD;
  if (raw == null || raw === "") return;
  const budget = Number(raw);
  if (Number.isFinite(budget) && estimatedUsd > budget) {
    throw new ProviderError("BUDGET_EXCEEDED", false, `Estimated ${provider} page cost exceeds SMART_IMPORT_PAGE_BUDGET_USD.`);
  }
}

export function imageDataUrl(mimeType: string, bytes: Uint8Array): string {
  return `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;
}

export function parseJsonObject(text: string): Record<string, unknown> {
  const trimmed = text.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(trimmed) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ProviderError("PROVIDER_DOWN", true, "OCR provider returned non-object JSON.");
  }
  return parsed as Record<string, unknown>;
}
