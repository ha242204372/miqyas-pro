import { assembleBuilderPaper, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getBranding } from "@/lib/branding";
import { error, readJson, withUser } from "@/lib/http";
import { bundleFilename, isZip, renderPaperBundle } from "@/lib/paper-bundle";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const assembled = await assembleBuilderPaper(parsed.data);
  if ("error" in assembled) return error(assembled.error, assembled.status);
  const branding = await getBranding(auth.user.instituteId);
  const url = new URL(request.url);
  const omrParam = url.searchParams.get("omr");
  const includeOmr = omrParam === null ? Boolean(parsed.data.showOmrSheet ?? assembled.paper.showOmrSheet) : omrParam === "1";
  try {
    const bytes = await renderPaperBundle({
      paper: assembled.paper,
      origin: url.origin,
      instituteName: branding.nameEn || assembled.paper.headerJson?.institute || "Miqyas Demo Academy",
      instituteAddress: branding.address || assembled.paper.headerJson?.address,
      includeOmr,
    });
    if (!isZip(bytes)) return error("Bundle export did not produce a valid ZIP", 500);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${bundleFilename(assembled.paper)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Bundle export failed", 500);
  }
}
