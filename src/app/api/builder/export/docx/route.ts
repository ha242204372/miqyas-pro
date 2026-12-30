import { assembleBuilderPaper, parseMedium, parseSetLabel, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getBranding } from "@/lib/branding";
import { error, readJson, withUser } from "@/lib/http";
import { paperDocxFilename, renderPaperDocx } from "@/lib/paper-docx";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const assembled = await assembleBuilderPaper(parsed.data);
  if ("error" in assembled) return error(assembled.error, assembled.status);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const setLabel = parseSetLabel(url.searchParams.get("set"));
  const medium = parseMedium(url.searchParams.get("medium"), assembled.paper.medium);
  const branding = await getBranding(auth.user.instituteId);
  const paper = { ...assembled.paper, medium };
  const bytes = await renderPaperDocx({
    paper,
    mode,
    setLabel,
    medium,
    instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
    instituteAddress: branding.address || paper.headerJson?.address,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paperDocxFilename(paper, mode, setLabel)}"`,
      "Cache-Control": "no-store",
    },
  });
}
