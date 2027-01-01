import { randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mockExamQuestions, mockExams, papers } from "@/db/schema";
import { error, json, readJson, withUser, rejectBadUuid } from "@/lib/http";
import { getPaperById } from "@/lib/papers";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  const mcqs = (paper.questions ?? []).filter((q) => q.questionType === "mcq");
  if (!mcqs.length) return error("Online mocks require at least one MCQ");

  const parsed = await readJson<{
    durationMinutes?: number;
    language?: "en" | "ar" | "ur";
    shuffleQuestions?: boolean;
  }>(request, { allowEmpty: true });
  if (parsed.response) return parsed.response;
  const body = parsed.data;

  const language =
    body.language ??
    (paper.medium === "ar" || paper.medium === "dual_en_ar"
      ? "ar"
      : paper.medium === "ur" || paper.medium === "dual_en_ur"
        ? "ur"
        : "en");

  const accessCode = `MQ-${randomBytes(3).toString("hex").toUpperCase()}`;
  const inserted = await db
    .insert(mockExams)
    .values({
      paperId: paper.id,
      instituteId: auth.user.instituteId,
      title: paper.title,
      curriculumId: paper.curriculumId,
      language,
      durationMinutes: body.durationMinutes ?? 30,
      totalMarks: mcqs.reduce((s, q) => s + (q.marksOverride ?? q.marks), 0),
      shuffleQuestions: Boolean(body.shuffleQuestions),
      accessCode,
      isActive: true,
    })
    .returning();

  await db.insert(mockExamQuestions).values(
    mcqs.map((q, i) => ({
      mockExamId: inserted[0].id,
      questionId: q.id,
      sortOrder: i,
      marks: q.marksOverride ?? q.marks,
    })),
  );

  await db.update(papers).set({ status: "published", updatedAt: new Date() }).where(eq(papers.id, id));
  return json({ mockExam: inserted[0] }, 201);
}
