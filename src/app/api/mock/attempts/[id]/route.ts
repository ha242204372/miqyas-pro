import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mockAnswers, mockAttempts, mockExams, questionAnswers, questions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { error, json, rejectBadUuid } from "@/lib/http";
import { resolveAnswer } from "@/lib/question-answers";

type Ctx = { params: Promise<{ id: string }> };

function canReviewAttempt(
  user: { role: string; instituteId: string; email: string },
  examInstituteId: string,
  attemptEmail: string | null,
) {
  if ((user.role === "admin" || user.role === "sub_admin" || user.role === "teacher") && user.instituteId === examInstituteId) {
    return true;
  }
  const sessionEmail = user.email.trim().toLowerCase();
  const ownerEmail = attemptEmail?.trim().toLowerCase() ?? "";
  return Boolean(ownerEmail) && ownerEmail === sessionEmail;
}

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const attempt = (await db.select().from(mockAttempts).where(eq(mockAttempts.id, id)).limit(1))[0];
  if (!attempt) return error("Attempt not found", 404);
  const exam = (
    await db.select().from(mockExams).where(eq(mockExams.id, attempt.mockExamId)).limit(1)
  )[0];
  if (!exam) return error("Attempt not found", 404);

  const user = await getSessionUser();
  if (!user || !canReviewAttempt(user, exam.instituteId, attempt.studentEmail)) {
    return error("Attempt not found", 404);
  }

  const submitted = Boolean(attempt.submittedAt);
  const answers = submitted
    ? await db
        .select({ answer: mockAnswers, question: questions, key: questionAnswers })
        .from(mockAnswers)
        .innerJoin(questions, eq(mockAnswers.questionId, questions.id))
        .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
        .where(eq(mockAnswers.attemptId, id))
    : [];

  return json({
    attempt,
    exam,
    review: answers.map((row) => {
      const key = resolveAnswer(row.question, row.key);
      return {
        questionId: row.question.id,
        stemEn: row.question.stemEn,
        stemUr: row.question.stemUr,
        stemAr: row.question.stemAr,
        optionsEn: row.question.optionsEn,
        optionsUr: row.question.optionsUr,
        optionsAr: row.question.optionsAr,
        selectedOptionIndex: row.answer.selectedOptionIndex,
        correctOptionIndex: key.correctOptionIndex,
        isCorrect: row.answer.isCorrect,
        explanationEn: key.explanationEn,
        explanationUr: key.explanationUr ?? null,
        explanationAr: key.explanationAr,
      };
    }),
  });
}
