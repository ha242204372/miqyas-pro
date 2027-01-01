import { READY_CONFIDENCE } from "@/lib/ingest/types";

const WEIGHTS: Record<string, number> = {
  "stem empty": 40,
  "Answer key missing": 30,
  "options identical": 25,
  "Urdu options identical": 25,
  "English options incomplete": 25,
  "Urdu options incomplete": 25,
  "English and Urdu option counts differ": 20,
  "symbol lost": 20,
  "Symbol lost: log base": 20,
  "Urdu digits/operators reversed": 20,
};

export function confidenceFromReasons(reasons: string[]): number {
  if (!reasons.length) return 100;
  let score = 100;
  for (const reason of reasons) {
    const named = WEIGHTS[reason];
    if (named) {
      score -= named;
      continue;
    }
    if (/empty$/.test(reason) || /incomplete/.test(reason)) score -= 20;
    else if (/reversed/.test(reason)) score -= 15;
    else score -= 12;
  }
  return Math.max(0, Math.min(99, score));
}

export function isReadyScore(score: number, reasons: string[]) {
  return reasons.length === 0 && score >= READY_CONFIDENCE;
}
