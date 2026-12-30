import { assembleBuilderPaper, parseSetLabel, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getBranding } from "@/lib/branding";
import { error, readJson, withUser } from "@/lib/http";
import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import { dropPaperPreview, storePaperPreview } from "@/lib/paper-preview-store";
import type { PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const assembled = await assembleBuilderPaper(body);
  if ("error" in assembled) return error(assembled.error === "Assemble a paper before downloading." ? "Assemble a paper before downloading a PDF." : assembled.error, assembled.status);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const setLabel: PaperSetLabel = parseSetLabel(url.searchParams.get("set"));
  const omrParam = url.searchParams.get("omr");
  const paper: PaperDTO = {
    ...assembled.paper,
    showOmrSheet: mode === "paper" && (omrParam === null ? Boolean(body.showOmrSheet) : omrParam === "1"),
  };

  const branding = await getBranding(auth.user.instituteId);
  const token = storePaperPreview(paper);
  const printUrl = new URL(`/papers/preview/${token}/print`, url.origin);
  printUrl.searchParams.set("mode", mode);
  printUrl.searchParams.set("set", setLabel);
  printUrl.searchParams.set("omr", paper.showOmrSheet ? "1" : "0");

  let bytes: Buffer | null = null;
  try {
    const browser = await findPdfBrowser();
    if (browser) {
      try {
        bytes = await renderUrlToPdf(printUrl.toString(), browser);
      } catch {
        bytes = null;
      }
    }
    if (!bytes) {
      bytes = await renderPaperPdfFallback({
        paper,
        mode,
        setLabel,
        instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
        instituteAddress: branding.address,
      });
    }
  } finally {
    dropPaperPreview(token);
  }
  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  try {
    bytes = await stampMiqyasPaperPdf(bytes, paper, mode, setLabel);
  } catch {
    return error("PDF export did not produce a valid PDF", 500);
  }
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  const filename = `${paper.title.replace(/[^\w\-]+/g, "_")}${mode === "key" ? "_answer_key" : ""}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
