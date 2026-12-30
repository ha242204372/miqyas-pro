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

export function buildWhatsAppShareMessage(input: WhatsAppShareInput) {
  const title = clean(input.title) || "Miqyas Pro paper";
  const classLabel = clean(input.classLabel);
  const subject = clean(input.subject);
  const meta = [classLabel, subject].filter(Boolean).join(" · ");
  const marks = typeof input.marks === "number" && Number.isFinite(input.marks) ? `${input.marks} marks` : "";
  const url = clean(input.url);
  const mockUrl = clean(input.mockUrl);
  const lines = [
    `Miqyas Pro · ${title}`,
    meta,
    marks,
    url ? `Paper: ${url}` : "",
    mockUrl ? `Timed Mock: ${mockUrl}` : "",
    "",
    `مقیاس پرو · ${title}`,
    meta ? `جماعت / مضمون: ${meta}` : "",
    marks ? `کل نمبر: ${input.marks}` : "",
    url ? `پرچہ: ${url}` : "",
    mockUrl ? `ٹائمڈ موک: ${mockUrl}` : "",
  ].filter((line, index, all) => line || (index > 0 && all[index - 1]));
  return lines.join("\n").trim();
}

export function buildWhatsAppShareUrl(input: WhatsAppShareInput) {
  return `https://wa.me/?text=${encodeURIComponent(buildWhatsAppShareMessage(input))}`;
}
