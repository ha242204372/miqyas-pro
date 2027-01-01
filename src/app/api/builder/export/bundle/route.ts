import { assembleBuilderPaper, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getSessionUser } from "@/lib/auth";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { getBranding } from "@/lib/branding";
import { freePaperQuotaHeaders, guardBuilderExport } from "@/lib/builder-export-guard";
import { error, readJson } from "@/lib/http";
import { bundleFilename, isZip, renderPaperBundle } from "@/lib/paper-bundle";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const assembled = await assembleBuilderPaper(parsed.data, await loadQuestionViewer(await getSessionUser()));
  if ("error" in assembled) return error(assembled.error, assembled.status);
  const guarded = await guardBuilderExport(assembled.paper, "key");
  if (!guarded.ok) return error(guarded.error, guarded.status);
  const user = await getSessionUser();
  const branding = await getBranding(user?.instituteId);
  const url = new URL(request.url);
  const omrParam = url.searchParams.get("omr");
  const includeOmr = omrParam === null ? Boolean(parsed.data.showOmrSheet ?? assembled.paper.showOmrSheet) : omrParam === "1";
  try {
    const bytes = await renderPaperBundle({
      paper: guarded.paper,
      origin: url.origin,
      instituteName: branding.nameEn || assembled.paper.headerJson?.institute || "Miqyas Demo Academy",
      instituteAddress: branding.address || assembled.paper.headerJson?.address,
      logoData: branding.logoData,
      includeOmr,
      freeWatermark: guarded.watermark,
    });
    if (!isZip(bytes)) return error("Bundle export did not produce a valid ZIP", 500);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${bundleFilename(assembled.paper)}"`,
        "Cache-Control": "no-store",
        ...freePaperQuotaHeaders(guarded.remaining),
      },
    });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Bundle export failed", 500);
  }
}
