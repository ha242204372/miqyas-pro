import { error, withUser, rejectBadUuid } from "@/lib/http";
import { getBranding } from "@/lib/branding";
import { getPaperById } from "@/lib/papers";
import { bundleFilename, isZip, renderPaperBundle } from "@/lib/paper-bundle";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  const branding = await getBranding(auth.user.instituteId);
  const url = new URL(request.url);
  const omrParam = url.searchParams.get("omr");
  const includeOmr = omrParam === null ? paper.showOmrSheet : omrParam === "1";
  try {
    const bytes = await renderPaperBundle({
      paper,
      origin: url.origin,
      instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
      instituteAddress: branding.address,
      includeOmr,
    });
    if (!isZip(bytes)) return error("Bundle export did not produce a valid ZIP", 500);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${bundleFilename(paper)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Bundle export failed", 500);
  }
}
