export type WhatsAppShareInput = {
  title: string;
  classLabel?: string | null;
  subject?: string | null;
  marks?: number | null;
  url: string;
  mockUrl?: string | null;
};

function clean(value: string | null | undefined) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function resolveShareUrl(url: string | null | undefined, origin = "") {
  const value = clean(url);
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  const base = clean(origin).replace(/\/$/, "");
  if (!base) return value;
  return `${base}${value.startsWith("/") ? value : `/${value}`}`;
}

export function resolveWhatsAppShareInput(input: WhatsAppShareInput, origin = ""): WhatsAppShareInput {
  return {
    ...input,
    url: resolveShareUrl(input.url, origin),
    mockUrl: input.mockUrl ? resolveShareUrl(input.mockUrl, origin) : input.mockUrl,
  };
}

export function buildWhatsAppShareMessage(input: WhatsAppShareInput, origin = "") {
  const resolved = resolveWhatsAppShareInput(input, origin);
  const title = clean(resolved.title) || "Miqyas Pro paper";
  const classLabel = clean(resolved.classLabel);
  const subject = clean(resolved.subject);
  const meta = [classLabel, subject].filter(Boolean).join(" · ");
  const marks = typeof resolved.marks === "number" && Number.isFinite(resolved.marks) ? `${resolved.marks} marks` : "";
  const url = clean(resolved.url);
  const mockUrl = clean(resolved.mockUrl);
  const lines = [
    `Miqyas Pro · ${title}`,
    meta,
    marks,
    url ? `Paper: ${url}` : "",
    mockUrl ? `Timed Mock: ${mockUrl}` : "",
    "",
    `مقیاس پرو · ${title}`,
    meta ? `جماعت / مضمون: ${meta}` : "",
    marks ? `کل نمبر: ${resolved.marks}` : "",
    url ? `پرچہ: ${url}` : "",
    mockUrl ? `ٹائمڈ موک: ${mockUrl}` : "",
  ].filter((line, index, all) => line || (index > 0 && all[index - 1]));
  return lines.join("\n").trim();
}

export function buildWhatsAppShareUrl(input: WhatsAppShareInput, origin = "") {
  return `https://wa.me/?text=${encodeURIComponent(buildWhatsAppShareMessage(input, origin))}`;
}
