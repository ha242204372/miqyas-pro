import { assembleBuilderPaper, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { getSessionUser } from "@/lib/auth";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { guardBuilderExport } from "@/lib/builder-export-guard";
import { error, json, readJson } from "@/lib/http";
import { storePaperPreview } from "@/lib/paper-preview-store";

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
  const token = storePaperPreview(guarded.paper);
  return json({ token, printPath: `/papers/preview/${token}/print` });
}
