import { eq } from "drizzle-orm";
import { db } from "@/db";
import { readyPapers } from "@/db/schema";
import { error } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import type { PaperSetLabel } from "@/lib/paper-sets";

export const runtime = "nodejs";
export const maxDuration = 60;

async function samplePaperId(region: string) {
  const slug = region === "gcc" ? "igcse-phy-core" : "ptb-phy9-dual";
  const row = (await db.select().from(readyPapers).where(eq(readyPapers.slug, slug)).limit(1))[0];
  return row?.paperId ?? null;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const setParam = url.searchParams.get("set");
  const setLabel: PaperSetLabel = setParam === "B" || setParam === "C" || setParam === "D" ? setParam : "A";
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const region = url.searchParams.get("region") === "gcc" ? "gcc" : "pk";
  const paperId = await samplePaperId(region);
  if (!paperId) return error("Sample paper is not available", 404);
  const paper = await getPaperById(paperId);
  if (!paper) return error("Sample paper is not available", 404);

  const printUrl = new URL(`/papers/${paperId}/print`, url.origin);
  printUrl.searchParams.set("mode", mode);
  printUrl.searchParams.set("set", setLabel);

  let bytes: Buffer | null = null;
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
      instituteName: paper.headerJson?.institute || "Miqyas Demo Academy",
      instituteAddress: "Lahore, Pakistan",
    });
  }
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return error("Sample PDF could not be generated", 500);

  const filename = `${region === "gcc" ? "igcse" : "ptb"}-sample-set-${setLabel}${mode === "key" ? "-key" : ""}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
