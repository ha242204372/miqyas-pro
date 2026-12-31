export const ESHEET_CLASSES = ["9th", "10th", "1st Year", "2nd Year", "IGCSE"] as const;
export type EsheetClass = (typeof ESHEET_CLASSES)[number];

export type EsheetPrefill = {
  mcqCount?: number;
  shortCount?: number;
  longCount?: number;
  q2Parts?: number;
  q3Parts?: number;
  q4Parts?: number;
  subject?: string;
  klass?: EsheetClass | string;
  title?: string;
};

function firstParam(params: URLSearchParams, keys: string[]) {
  for (const key of keys) {
    const value = params.get(key);
    if (value !== null && value.trim()) return value.trim();
  }
  return "";
}

function parseCount(value: string, min: number, max: number) {
  if (!value) return undefined;
  const numeric = Math.floor(Number(value));
  if (!Number.isFinite(numeric)) return undefined;
  return Math.min(max, Math.max(min, numeric));
}

export function mapEsheetClass(value: string | null | undefined): string | undefined {
  const raw = (value ?? "").trim();
  if (!raw) return undefined;
  const lower = raw.toLowerCase().replace(/[_-]+/g, " ");
  if (ESHEET_CLASSES.includes(raw as EsheetClass)) return raw;
  if (/\bigcse\b/.test(lower)) return "IGCSE";
  if (/\b(12|2nd year|second year|inter(mediate)? part ii)\b/.test(lower) || lower === "12th" || lower === "12th class") {
    return "2nd Year";
  }
  if (/\b(11|1st year|first year|inter(mediate)? part i)\b/.test(lower) || lower === "11th" || lower === "11th class") {
    return "1st Year";
  }
  if (/\b(10|10th|matric part ii)\b/.test(lower)) return "10th";
  if (/\b(9|9th|matric part i)\b/.test(lower)) return "9th";
  return raw;
}

export function splitShortParts(shortCount: number) {
  const total = Math.min(36, Math.max(0, Math.floor(shortCount)));
  const q2Parts = Math.min(12, total);
  const rest = total - q2Parts;
  const q3Parts = Math.min(12, rest);
  const q4Parts = Math.min(12, rest - q3Parts);
  return {
    q2Parts: Math.max(1, q2Parts || 1),
    q3Parts: q3Parts || (total > 0 ? 1 : 6),
    q4Parts: q4Parts || (total > 0 ? 1 : 3),
  };
}

export function parseEsheetQuery(input: URLSearchParams | Record<string, string | string[] | undefined> | string) {
  const params =
    typeof input === "string"
      ? new URLSearchParams(input.startsWith("?") ? input.slice(1) : input)
      : input instanceof URLSearchParams
        ? input
        : new URLSearchParams(
            Object.entries(input).flatMap(([key, value]) => {
              if (Array.isArray(value)) return value.map((item) => [key, item] as [string, string]);
              return value ? [[key, value] as [string, string]] : [];
            }),
          );

  const mcqCount = parseCount(firstParam(params, ["mcq", "mcqCount", "mcqs"]), 12, 20);
  const shortCount = parseCount(firstParam(params, ["short", "shortCount", "shorts"]), 0, 36);
  const longCount = parseCount(firstParam(params, ["long", "longCount", "longs"]), 1, 5);
  const subject = firstParam(params, ["subject", "subjectLabel"]) || undefined;
  const klass = mapEsheetClass(firstParam(params, ["class", "klass", "classLabel", "grade"]));
  const title = firstParam(params, ["title", "examTitle", "paper"]) || undefined;
  const shorts = shortCount === undefined ? undefined : splitShortParts(shortCount);

  const prefill: EsheetPrefill = {};
  if (mcqCount !== undefined) prefill.mcqCount = mcqCount;
  if (shortCount !== undefined) {
    prefill.shortCount = shortCount;
    prefill.q2Parts = shorts?.q2Parts;
    prefill.q3Parts = shorts?.q3Parts;
    prefill.q4Parts = shorts?.q4Parts;
  }
  if (longCount !== undefined) prefill.longCount = longCount;
  if (subject) prefill.subject = subject;
  if (klass) prefill.klass = klass;
  if (title) prefill.title = title;
  return prefill;
}

export function buildEsheetHref(input: {
  mcq?: number | null;
  short?: number | null;
  long?: number | null;
  subject?: string | null;
  klass?: string | null;
  title?: string | null;
}) {
  const params = new URLSearchParams();
  if (input.mcq !== undefined && input.mcq !== null) params.set("mcq", String(input.mcq));
  if (input.short !== undefined && input.short !== null) params.set("short", String(input.short));
  if (input.long !== undefined && input.long !== null) params.set("long", String(input.long));
  if (input.subject) params.set("subject", input.subject);
  if (input.klass) params.set("class", input.klass);
  if (input.title) params.set("title", input.title);
  const query = params.toString();
  return query ? `/e-sheet?${query}` : "/e-sheet";
}
