import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, importDrafts, importJobs } from "@/db/schema";
import { chapterAllowedForInstitute } from "@/lib/chapter-access";
import { error, json, readJson, withImporter, rejectBadUuid } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const draft = (await db.select().from(importDrafts).where(eq(importDrafts.id, id)).limit(1))[0];
  if (!draft) return error("Draft not found.", 404);
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, draft.jobId)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Draft not found.", 404);
  const parsed = await readJson<{
    stemEn?: string;
    optionsEn?: string[];
    correctOptionIndex?: number | null;
    reviewStatus?: "pending" | "approved" | "rejected";
    bucket?: "ready" | "needs_fix" | "already_in_bank";
    chapterId?: string;
    duplicateAction?: "skip" | "update";
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (body.chapterId) {
    const chapter = (await db.select().from(chapters).where(eq(chapters.id, body.chapterId)).limit(1))[0];
    if (!chapter || chapter.subjectId !== job.subjectId) return error("Choose a chapter that belongs to this subject.");
    if (!(await chapterAllowedForInstitute(body.chapterId, auth.user.instituteId))) {
      return error("Choose a chapter that belongs to this subject.");
    }
  }
  const updated = (
    await db
      .update(importDrafts)
      .set({
        stemEn: body.stemEn ?? draft.stemEn,
        optionsEn: body.optionsEn ?? draft.optionsEn,
        correctOptionIndex: body.correctOptionIndex === undefined ? draft.correctOptionIndex : body.correctOptionIndex,
        reviewStatus: body.reviewStatus ?? draft.reviewStatus,
        bucket: body.bucket ?? draft.bucket,
        chapterId: body.chapterId ?? draft.chapterId,
        duplicateAction: body.duplicateAction ?? draft.duplicateAction,
        updatedAt: new Date(),
      })
      .where(eq(importDrafts.id, id))
      .returning()
  )[0];
  return json({ draft: updated });
}
