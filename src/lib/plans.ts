export const FREE_WATERMARK_TEXT = "Made free with Miqyas Pro";

export function paidPlanNames() {
  const raw = process.env.PAID_PLANS ?? "pro,academy,school,teacher,paid";
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function isPaidPlan(plan: string | null | undefined) {
  const value = (plan ?? "").trim().toLowerCase();
  if (!value || value === "free" || value === "none") return false;
  return paidPlanNames().includes(value);
}

export function freePapersPerDay() {
  const numeric = Math.floor(Number(process.env.FREE_PAPERS_PER_DAY ?? 2));
  if (!Number.isFinite(numeric) || numeric < 0) return 2;
  return numeric;
}

export function utcDayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function remainingFreePapers(used: number, limit = freePapersPerDay()) {
  return Math.max(0, limit - Math.max(0, used));
}

export function shouldApplyFreeWatermark(input: { signedIn: boolean; paidPlan: boolean }) {
  return !(input.signedIn && input.paidPlan);
}

export function canSkipFreeQuota(input: { signedIn: boolean; paidPlan: boolean }) {
  return input.signedIn && input.paidPlan;
}

export function quotaDecision(input: {
  signedIn: boolean;
  paidPlan: boolean;
  used: number;
  paperAlreadyCounted: boolean;
  limit?: number;
}) {
  if (canSkipFreeQuota(input)) {
    return { allowed: true, remaining: null as number | null, watermark: false, consume: false };
  }
  const limit = input.limit ?? freePapersPerDay();
  if (input.paperAlreadyCounted) {
    return { allowed: true, remaining: remainingFreePapers(input.used, limit), watermark: true, consume: false };
  }
  if (input.used >= limit) {
    return { allowed: false, remaining: 0, watermark: true, consume: false };
  }
  return {
    allowed: true,
    remaining: remainingFreePapers(input.used + 1, limit),
    watermark: shouldApplyFreeWatermark(input),
    consume: true,
  };
}
