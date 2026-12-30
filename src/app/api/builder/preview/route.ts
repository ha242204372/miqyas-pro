import { assembleBuilderPaper, type BuilderExportBody } from "@/lib/assemble-builder-paper";
import { error, json, readJson, withUser } from "@/lib/http";
import { storePaperPreview } from "@/lib/paper-preview-store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<BuilderExportBody>(request);
  if (parsed.response) return parsed.response;
  const assembled = await assembleBuilderPaper(parsed.data);
  if ("error" in assembled) return error(assembled.error, assembled.status);
  const token = storePaperPreview(assembled.paper);
  return json({ token, printPath: `/papers/preview/${token}/print` });
}
