import { assembleBuilderPaper, parseSetLabel, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getBranding } from "@/lib/branding";
import { freePaperQuotaHeaders, guardBuilderExport } from "@/lib/builder-export-guard";
import { getSessionUser } from "@/lib/auth";
import { error, readJson } from "@/lib/http";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import { dropPaperPreview, storePaperPreview } from "@/lib/paper-preview-store";
import type { PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const assembled = await assembleBuilderPaper(body, await loadQuestionViewer(await getSessionUser()));
  if ("error" in assembled) return error(assembled.error === "Assemble a paper before downloading." ? "Assemble a paper before downloading a PDF." : assembled.error, assembled.status);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const guarded = await guardBuilderExport(assembled.paper, mode);
  if (!guarded.ok) return error(guarded.error, guarded.status);
  const setLabel: PaperSetLabel = parseSetLabel(url.searchParams.get("set"));
  const omrParam = url.searchParams.get("omr");
  const paper: PaperDTO = {
    ...guarded.paper,
    showOmrSheet: mode === "paper" && (omrParam === null ? Boolean(body.showOmrSheet) : omrParam === "1"),
  };

  const user = await getSessionUser();
  const branding = await getBranding(user?.instituteId);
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
        logoData: branding.logoData,
        freeWatermark: guarded.watermark,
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
      ...freePaperQuotaHeaders(guarded.remaining),
    },
  });
}
