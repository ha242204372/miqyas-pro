export const MCQ_MIN = 20;
export const MCQ_MAX = 100;

export function mcqCountInRange(value: unknown) {
  const numeric = Math.floor(Number(value ?? 0));
  return Number.isFinite(numeric) && numeric >= MCQ_MIN && numeric <= MCQ_MAX;
}

export function clampMcqCount(value: unknown) {
  const numeric = Math.floor(Number(value ?? 0));
  if (!Number.isFinite(numeric)) return MCQ_MIN;
  return Math.min(MCQ_MAX, Math.max(MCQ_MIN, numeric));
}
