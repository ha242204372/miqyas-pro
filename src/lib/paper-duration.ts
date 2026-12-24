export const DEFAULT_PAPER_MINUTES = 45;

export function formatPaperDuration(value: unknown) {
  const minutes = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(minutes) || minutes <= 0) return `${DEFAULT_PAPER_MINUTES} Min`;
  return `${Math.round(minutes)} Min`;
}

export function paperDurationMinutes(studioJson: Record<string, unknown> | null | undefined) {
  const value = studioJson?.durationMinutes;
  const minutes = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.round(minutes);
}
