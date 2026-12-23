import { error, withUser } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { renderUrlToPdf } from "@/lib/paper-pdf";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const set = url.searchParams.get("set");
  const printUrl = new URL(`/papers/${id}/print`, url.origin);
  printUrl.searchParams.set("mode", mode);
  if (set) printUrl.searchParams.set("set", set);

  try {
    const bytes = await renderUrlToPdf(printUrl.toString());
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
