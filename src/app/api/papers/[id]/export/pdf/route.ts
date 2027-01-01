import { error, withUser, rejectBadUuid } from "@/lib/http";
import { getBranding } from "@/lib/branding";
import { getPaperById } from "@/lib/papers";
import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import type { PaperSetLabel } from "@/lib/paper-sets";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const requestedSet = url.searchParams.get("set");
  const setLabel: PaperSetLabel = requestedSet === "B" || requestedSet === "C" || requestedSet === "D" ? requestedSet : "A";
  const omrParam = url.searchParams.get("omr");
  const includeOmr = mode === "paper" && (omrParam === null ? paper.showOmrSheet : omrParam === "1");
  paper.showOmrSheet = includeOmr;
  const printUrl = new URL(`/papers/${id}/print`, url.origin);
  printUrl.searchParams.set("mode", mode);
  printUrl.searchParams.set("set", setLabel);
  printUrl.searchParams.set("omr", includeOmr ? "1" : "0");

  try {
    const browser = await findPdfBrowser();
    let bytes: Buffer | null = null;
    if (browser) {
      try {
        bytes = await renderUrlToPdf(printUrl.toString(), browser);
      } catch {
        bytes = null;
      }
    }
    if (!bytes) {
      const branding = await getBranding(auth.user.instituteId);
      bytes = await renderPaperPdfFallback({
        paper,
        mode,
        setLabel,
        instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
        instituteAddress: branding.address,
      });
    }
    if (bytes.subarray(0, 5).toString() !== "%PDF-") {
      return error("PDF export did not produce a valid PDF", 500);
    }
    bytes = await stampMiqyasPaperPdf(bytes, paper, mode, setLabel);
    if (bytes.subarray(0, 5).toString() !== "%PDF-") {
      return error("PDF export did not produce a valid PDF", 500);
    }
    const filename = `${paper.title.replace(/[^\w\-]+/g, "_")}${mode === "key" ? "_answer_key" : ""}.pdf`;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "PDF export failed";
    return error(message, 500);
  }
}
