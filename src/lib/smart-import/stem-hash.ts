import { createHash } from "node:crypto";

/** Same normalization the 0016 backfill uses, so new rows match stored hashes. */
export function normalizeStemForHash(stem: string) {
  return stem.toLowerCase().trim().replace(/\s+/g, " ");
}

export function stemHash(stem: string) {
  return createHash("sha256").update(normalizeStemForHash(stem)).digest("hex");
}

export function isArabicScript(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}
