import { pdfResponse, renderAcademicPdf, type AcademicExportBody } from "@/lib/academic-export";
import { error, readJson } from "@/lib/http";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await readJson<AcademicExportBody>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body?.kind || !["syllabus", "datesheet", "revision"].includes(body.kind)) {
    return error("Choose a syllabus, date sheet, or revision export.");
  }
  if (body.kind === "syllabus" && !body.plan?.weeks?.length) return error("Generate a syllabus plan first.");
  if (body.kind === "datesheet" && !body.sheet?.rows?.length) return error("Add date sheet rows first.");
  if (body.kind === "revision" && !body.plan?.days?.length) return error("Generate a revision plan first.");

  const origin = new URL(request.url).origin;
  const { bytes, filename } = await renderAcademicPdf(body, origin);
  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  return pdfResponse(bytes, filename);
}
