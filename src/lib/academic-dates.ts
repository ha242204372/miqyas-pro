const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const WEEKDAYS_EN = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export const WEEKDAYS_UR = ["اتوار", "پیر", "منگل", "بدھ", "جمعرات", "جمعہ", "ہفتہ"] as const;

export const MONTHS_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value) return false;
  const match = ISO_DATE.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function parseIsoUtcMs(value: string): number | null {
  if (!isIsoDate(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

export function formatIsoUtc(ms: number) {
  const date = new Date(ms);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDaysIso(iso: string, days: number) {
  const ms = parseIsoUtcMs(iso);
  if (ms === null) return iso;
  return formatIsoUtc(ms + days * 86_400_000);
}

export function daysBetweenIso(from: string, to: string) {
  const start = parseIsoUtcMs(from);
  const end = parseIsoUtcMs(to);
  if (start === null || end === null) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function weekdayFromIso(iso: string) {
  const ms = parseIsoUtcMs(iso);
  if (ms === null) return { index: -1, en: "", ur: "" };
  const index = new Date(ms).getUTCDay();
  return { index, en: WEEKDAYS_EN[index], ur: WEEKDAYS_UR[index] };
}

export function formatDisplayDate(iso: string) {
  const ms = parseIsoUtcMs(iso);
  if (ms === null) return iso;
  const date = new Date(ms);
  return `${date.getUTCDate()} ${MONTHS_EN[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function formatDisplayDateUr(iso: string) {
  const weekday = weekdayFromIso(iso);
  if (!weekday.en) return iso;
  return `${weekday.ur}، ${formatDisplayDate(iso)}`;
}

/** Local calendar date as YYYY-MM-DD. Call only after mount. */
export function localTodayIso(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function clampInt(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}
