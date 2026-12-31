import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import { dropPaperPreview, storePaperPreview } from "@/lib/paper-preview-store";
import type { PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export async function renderPaperPdfBytes(input: {
  paper: PaperDTO;
  mode: "paper" | "key";
  setLabel: PaperSetLabel;
  origin: string;
  instituteName: string;
  instituteAddress?: string | null;
  logoData?: string | null;
  freeWatermark?: boolean;
  preferFallback?: boolean;
}) {
  const paper: PaperDTO = {
    ...input.paper,
    showOmrSheet: input.mode === "paper" && Boolean(input.paper.showOmrSheet),
    headerJson: {
      ...(input.paper.headerJson ?? {}),
      institute: input.instituteName,
      ...(input.instituteAddress || input.paper.headerJson?.address
        ? { address: input.instituteAddress || input.paper.headerJson?.address || "" }
        : {}),
      logoData: input.logoData || input.paper.headerJson?.logoData || "/logo.svg",
    },
  };
  let bytes: Buffer | null = null;

  if (!input.preferFallback) {
    const token = storePaperPreview(paper);
    const printUrl = new URL(`/papers/preview/${token}/print`, input.origin);
    printUrl.searchParams.set("mode", input.mode);
    printUrl.searchParams.set("set", input.setLabel);
    printUrl.searchParams.set("omr", paper.showOmrSheet ? "1" : "0");
    try {
      const browser = await findPdfBrowser();
      if (browser) {
        try {
          bytes = await renderUrlToPdf(printUrl.toString(), browser);
        } catch {
          bytes = null;
        }
      }
    } finally {
      dropPaperPreview(token);
    }
  }

  if (!bytes) {
    bytes = await renderPaperPdfFallback({
      paper,
      mode: input.mode,
      setLabel: input.setLabel,
      instituteName: input.instituteName,
      instituteAddress: input.instituteAddress,
      logoData: input.logoData || input.paper.headerJson?.logoData,
      freeWatermark: input.freeWatermark,
    });
  }

  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("PDF export did not produce a valid PDF");
  }
  bytes = await stampMiqyasPaperPdf(bytes, paper, input.mode, input.setLabel);
  if (bytes.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("PDF export did not produce a valid PDF");
  }
  return bytes;
}
