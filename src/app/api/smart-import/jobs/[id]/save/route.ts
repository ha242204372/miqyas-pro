import { eq } from "drizzle-orm";
import { db } from "@/db";
import { importJobs } from "@/db/schema";
import { error, json, withImporter, rejectBadUuid } from "@/lib/http";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { saveApprovedDrafts } from "@/lib/smart-import/save";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Import job not found.", 404);
  try {
    const result = await saveApprovedDrafts({
      jobId: id,
      viewer: await loadQuestionViewer(auth.user),
      userId: auth.user.id,
    });
    return json(result);
  } catch (err) {
    return error(err instanceof Error ? err.message : "Save failed.", 400);
  }
}
