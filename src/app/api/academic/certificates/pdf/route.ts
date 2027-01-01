import { pdfResponse, renderAcademicPdf } from "@/lib/academic-export";
import type { CertificateRecipient } from "@/lib/certificate-csv";
import { defaultCertificateStudio, type CertificateStudio } from "@/lib/certificates";
import { error, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await readJson<{ studio?: CertificateStudio; recipients?: CertificateRecipient[] }>(request);
  if (parsed.response) return parsed.response;
  const recipients = Array.isArray(parsed.data.recipients) ? parsed.data.recipients.filter((row) => row?.name?.trim()) : [];
  if (!recipients.length) return error("Add at least one certificate recipient.");
  const studio = { ...defaultCertificateStudio(), ...(parsed.data.studio ?? {}) };
  const origin = new URL(request.url).origin;
  const { bytes, filename } = await renderAcademicPdf({ kind: "certificates", studio, recipients }, origin);
  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  return pdfResponse(bytes, filename);
}
