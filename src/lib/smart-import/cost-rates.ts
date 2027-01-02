/**
 * Central Smart Import OCR/AI rate table.
 *
 * Cloud rates are copied from architecture §4.4 (Dec 2026 published prices) and
 * MUST be re-verified against the live vendor price pages before launch.
 * Local engines report $0 API cost; latency is still measured.
 */

export type CostProviderId = "gemini-2.5-flash" | "gpt-4o-mini" | "local_tesseract" | "local_paddle";

export type TokenRate = {
  provider: CostProviderId;
  /** USD per 1 million input tokens. */
  inputUsdPerMillion: number;
  /** USD per 1 million output tokens. */
  outputUsdPerMillion: number;
  source: string;
  needsReverificationBeforeLaunch: boolean;
};

export const COST_RATES: Record<CostProviderId, TokenRate> = {
  "gemini-2.5-flash": {
    provider: "gemini-2.5-flash",
    inputUsdPerMillion: 0.3,
    outputUsdPerMillion: 2.5,
    source: "Architecture §4.4 / LiteLLM Dec 2026 — re-verify before launch",
    needsReverificationBeforeLaunch: true,
  },
  "gpt-4o-mini": {
    provider: "gpt-4o-mini",
    inputUsdPerMillion: 0.15,
    outputUsdPerMillion: 0.6,
    source: "Architecture §4.4 / Bifrost Dec 2026 — re-verify before launch",
    needsReverificationBeforeLaunch: true,
  },
  local_tesseract: {
    provider: "local_tesseract",
    inputUsdPerMillion: 0,
    outputUsdPerMillion: 0,
    source: "Local CPU OCR; $0 API",
    needsReverificationBeforeLaunch: false,
  },
  local_paddle: {
    provider: "local_paddle",
    inputUsdPerMillion: 0,
    outputUsdPerMillion: 0,
    source: "Local CPU OCR; $0 API",
    needsReverificationBeforeLaunch: false,
  },
};

export function estimateUsd(provider: CostProviderId, inputTokens: number, outputTokens: number): number {
  const rate = COST_RATES[provider];
  const usd = (inputTokens / 1_000_000) * rate.inputUsdPerMillion + (outputTokens / 1_000_000) * rate.outputUsdPerMillion;
  return Math.round(usd * 1_000_000) / 1_000_000;
}

export function fillCost(
  provider: CostProviderId,
  inputTokens: number,
  outputTokens: number,
  latencyMs: number,
) {
  return {
    provider,
    inputTokens,
    outputTokens,
    estimatedUsd: estimateUsd(provider, inputTokens, outputTokens),
    latencyMs,
  };
}

/** Conservative pre-call estimate from architecture §4.4 (~1400 in / 800 out). */
export const TYPICAL_PAGE_TOKENS = { inputTokens: 1400, outputTokens: 800 };

export function typicalPageUsd(provider: CostProviderId): number {
  return estimateUsd(provider, TYPICAL_PAGE_TOKENS.inputTokens, TYPICAL_PAGE_TOKENS.outputTokens);
}
