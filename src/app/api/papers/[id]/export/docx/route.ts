import { error, withUser, rejectBadUuid } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { getBranding } from "@/lib/branding";
import { parseMedium, parseSetLabel } from "@/lib/assemble-builder-paper";
import { paperDocxFilename, renderPaperDocx } from "@/lib/paper-docx";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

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
  const mode = url.searchParams.get("mode") === "key" || url.searchParams.get("part") === "key" ? "key" : "paper";
  const setLabel = parseSetLabel(url.searchParams.get("set"));
  const medium = parseMedium(url.searchParams.get("medium"), paper.medium);
  const bytes = await renderPaperDocx({
    paper: { ...paper, medium },
    mode,
    setLabel,
    medium,
    instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
    instituteAddress: branding.address,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paperDocxFilename(paper, mode, setLabel)}"`,
      "Cache-Control": "no-store",
    },
  });
}
