import { eq } from "drizzle-orm";
import { db } from "@/db";
import { aiQuestionDrafts, chapters, curricula, grades, knowledgeSources, questions, subjects } from "@/db/schema";
import { error, json, withImporter, rejectBadUuid } from "@/lib/http";
import { upsertQuestionAnswer } from "@/lib/question-answers";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const draft = (await db.select().from(aiQuestionDrafts).where(eq(aiQuestionDrafts.id, id)).limit(1))[0];
  if (!draft) return error("Draft not found", 404);
  if (!draft.chapterId) return error("Assign a chapter before approving");
  if (draft.status === "approved") return error("Draft already approved", 409);

  const node = await db
    .select({ curriculumId: curricula.id })
    .from(chapters)
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .where(eq(chapters.id, draft.chapterId))
    .limit(1);
  if (!node[0]) return error("Chapter not found", 404);

  const inserted = await db
    .insert(questions)
    .values({
      chapterId: draft.chapterId,
      curriculumId: node[0].curriculumId,
      questionTypeId: draft.questionTypeId,
      difficulty: draft.difficulty,
      marks: draft.marks,
      stemEn: draft.stemEn,
      stemUr: draft.stemUr,
      stemAr: draft.stemAr,
      optionsEn: draft.optionsEn,
      optionsUr: draft.optionsUr,
      optionsAr: draft.optionsAr,
      correctOptionIndex: draft.correctOptionIndex,
      answerKeyEn: draft.answerKeyEn,
      answerKeyUr: draft.answerKeyUr,
      answerKeyAr: draft.answerKeyAr,
      explanationEn: draft.explanationEn,
      explanationAr: draft.explanationAr,
      boardTag: "INGEST",
      isCustom: true,
      sloId: draft.sloId,
      syllabusTags: draft.syllabusTags ?? [],
    })
    .returning();
  await upsertQuestionAnswer(inserted[0].id, {
    correctOptionIndex: inserted[0].correctOptionIndex,
    answerKeyEn: inserted[0].answerKeyEn,
    answerKeyUr: inserted[0].answerKeyUr,
    answerKeyAr: inserted[0].answerKeyAr,
    explanationEn: inserted[0].explanationEn,
    explanationAr: inserted[0].explanationAr,
  });

  await db.update(aiQuestionDrafts).set({ status: "approved" }).where(eq(aiQuestionDrafts.id, id));
  await db
    .update(knowledgeSources)
    .set({ status: "processed" })
    .where(eq(knowledgeSources.id, draft.sourceId));

  return json({ question: inserted[0] });
}
