import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { paperQuestions, papers, questions } from "@/db/schema";
import { error, json, readJson, withUser, rejectBadUuid } from "@/lib/http";
import { getPaperById } from "@/lib/papers";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  return json({ paper });
}

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const existing = await getPaperById(id, auth.user.instituteId);
  if (!existing) return error("Paper not found", 404);
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const questionIds: string[] = Array.isArray(body.questionIds)
    ? body.questionIds
    : existing.questions?.map((q) => q.id) ?? [];
  const qRows = questionIds.length
    ? await db.select().from(questions).where(inArray(questions.id, questionIds))
    : [];
  const marksById = (body.marksById ?? {}) as Record<string, number>;
  const totalMarks = questionIds.reduce((sum, qid) => {
    const q = qRows.find((row) => row.id === qid);
    const override = Number(marksById[qid]);
    return sum + (Number.isFinite(override) ? override : (q?.marks ?? 0));
  }, 0);

  let nextTitle = body.title ?? existing.title;
  if (body.title && body.title !== existing.title) {
    const clash = await db
      .select({ id: papers.id })
      .from(papers)
      .where(and(eq(papers.instituteId, auth.user.instituteId), eq(papers.title, body.title)))
      .limit(1);
    if (clash[0] && clash[0].id !== id) nextTitle = `${body.title} (${Date.now()})`;
  }

  await db
    .update(papers)
    .set({
      title: nextTitle,
      curriculumId: body.curriculumId ?? existing.curriculumId,
      subjectId: body.subjectId ?? existing.subjectId,
      medium: body.medium ?? existing.medium,
      layoutMode: body.layoutMode ?? existing.layoutMode,
      watermarkText: body.watermarkText ?? existing.watermarkText,
      showAnswerKey: body.showAnswerKey ?? existing.showAnswerKey,
      showOmrSheet: body.showOmrSheet ?? existing.showOmrSheet,
      totalMarks,
      status: body.status ?? existing.status,
      headerJson: body.headerJson ?? existing.headerJson,
      setCount: body.setCount ?? existing.setCount ?? 1,
      orPairing: body.orPairing ?? existing.orPairing ?? false,
      answerSpace: body.answerSpace ?? existing.answerSpace ?? "normal",
      twoUp: body.twoUp ?? existing.twoUp ?? false,
      showRubric: body.showRubric ?? existing.showRubric ?? false,
      showQr: body.showQr ?? existing.showQr ?? true,
      studioJson: body.studioJson ?? existing.studioJson ?? null,
      updatedAt: new Date(),
    })
    .where(and(eq(papers.id, id), eq(papers.instituteId, auth.user.instituteId)));

  if (Array.isArray(body.questionIds)) {
    await db.delete(paperQuestions).where(eq(paperQuestions.paperId, id));
    if (questionIds.length) {
      await db.insert(paperQuestions).values(
        questionIds.map((questionId, index) => ({
          paperId: id,
          questionId,
          sortOrder: index,
          marksOverride: Number.isFinite(Number(marksById[questionId]))
            ? Number(marksById[questionId])
            : (qRows.find((q) => q.id === questionId)?.marks ?? 1),
        })),
      );
    }
  }

  const paper = await getPaperById(id, auth.user.instituteId);
  return json({ paper });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  await db
    .delete(papers)
    .where(and(eq(papers.id, id), eq(papers.instituteId, auth.user.instituteId)));
  return json({ ok: true });
}
