import { db } from "@/db";
import { paperQuestions, papers } from "@/db/schema";
import { error, json, withUser, rejectBadUuid } from "@/lib/http";
import { getPaperById } from "@/lib/papers";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);

  const inserted = await db
    .insert(papers)
    .values({
      instituteId: auth.user.instituteId,
      createdBy: auth.user.id,
      title: `${paper.title} (Copy ${Date.now().toString().slice(-4)})`,
      curriculumId: paper.curriculumId,
      subjectId: paper.subjectId,
      medium: paper.medium,
      layoutMode: paper.layoutMode,
      watermarkText: paper.watermarkText,
      showAnswerKey: paper.showAnswerKey,
      showOmrSheet: paper.showOmrSheet,
      totalMarks: paper.totalMarks,
      status: "draft",
      headerJson: paper.headerJson,
    })
    .returning();

  if (paper.questions?.length) {
    await db.insert(paperQuestions).values(
      paper.questions.map((q) => ({
        paperId: inserted[0].id,
        questionId: q.id,
        sortOrder: q.sortOrder,
        marksOverride: q.marksOverride,
      })),
    );
  }
  return json({ paper: inserted[0] }, 201);
}
