import { consumeFreePaperQuota, paperQuotaKey } from "@/lib/free-quota";
import { FREE_WATERMARK_TEXT } from "@/lib/plans";
import { stripPaperAnswers } from "@/lib/strip-answers";
import type { PaperDTO } from "@/lib/types";

export async function guardBuilderExport(paper: PaperDTO, mode: "paper" | "key" = "paper") {
  const questionIds = (paper.questions ?? []).map((question) => question.id);
  const quota = await consumeFreePaperQuota(paperQuotaKey(questionIds, paper.title));
  if (!quota.allowed) {
    return { ok: false as const, error: quota.error, status: 429 as const };
  }
  const next: PaperDTO = {
    ...(mode === "paper" ? stripPaperAnswers(paper) : paper),
    watermarkText: quota.watermark ? FREE_WATERMARK_TEXT : paper.watermarkText,
    headerJson: {
      ...(paper.headerJson ?? {}),
      ...(quota.watermark ? { freeWatermark: "1" } : {}),
    },
  };
  return { ok: true as const, paper: next, watermark: quota.watermark, remaining: quota.remaining };
}

export function freePaperQuotaHeaders(remaining: number | null | undefined): Record<string, string> {
  if (typeof remaining !== "number") return {};
  return { "X-Free-Papers-Remaining": String(remaining) };
}
