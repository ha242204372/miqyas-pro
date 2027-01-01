import { assembleBuilderPaper, parseMedium, parseSetLabel, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getSessionUser } from "@/lib/auth";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { getBranding } from "@/lib/branding";
import { freePaperQuotaHeaders, guardBuilderExport } from "@/lib/builder-export-guard";
import { error, readJson } from "@/lib/http";
import { paperDocxFilename, renderPaperDocx } from "@/lib/paper-docx";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const assembled = await assembleBuilderPaper(parsed.data, await loadQuestionViewer(await getSessionUser()));
  if ("error" in assembled) return error(assembled.error, assembled.status);

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const guarded = await guardBuilderExport(assembled.paper, mode);
  if (!guarded.ok) return error(guarded.error, guarded.status);
  const setLabel = parseSetLabel(url.searchParams.get("set"));
  const medium = parseMedium(url.searchParams.get("medium"), assembled.paper.medium);
  const user = await getSessionUser();
  const branding = await getBranding(user?.instituteId);
  const paper = { ...guarded.paper, medium };
  const bytes = await renderPaperDocx({
    paper,
    mode,
    setLabel,
    medium,
    instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
    instituteAddress: branding.address || paper.headerJson?.address,
    logoData: branding.logoData,
    freeWatermark: guarded.watermark,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paperDocxFilename(paper, mode, setLabel)}"`,
      "Cache-Control": "no-store",
      ...freePaperQuotaHeaders(guarded.remaining),
    },
  });
}
