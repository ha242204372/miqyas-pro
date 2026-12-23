import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  mockAnswers,
  mockAttempts,
  mockExamQuestions,
  mockExams,
  questions,
} from "@/db/schema";
import { error, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const attempt = (await db.select().from(mockAttempts).where(eq(mockAttempts.id, id)).limit(1))[0];
  if (!attempt) return error("Attempt not found", 404);
  if (attempt.submittedAt) return error("Attempt already submitted", 409);

  const exam = (
    await db.select().from(mockExams).where(eq(mockExams.id, attempt.mockExamId)).limit(1)
  )[0];
  const body = (await request.json()) as {
    answers?: { questionId: string; selectedOptionIndex: number | null; flagged?: boolean }[];
    timeSpentSeconds?: number;
  };

  const qRows = await db
    .select({
      question: questions,
      marks: mockExamQuestions.marks,
      chapterName: chapters.nameEn,
      sortOrder: mockExamQuestions.sortOrder,
    })
    .from(mockExamQuestions)
    .innerJoin(questions, eq(mockExamQuestions.questionId, questions.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .where(eq(mockExamQuestions.mockExamId, attempt.mockExamId));
  qRows.sort((a, b) => a.sortOrder - b.sortOrder);

  const answerMap = new Map((body.answers ?? []).map((a) => [a.questionId, a]));
  let score = 0;
  const breakdown: Record<string, { correct: number; total: number; accuracy: number }> = {};
  const review = [];

  for (const row of qRows) {
    const given = answerMap.get(row.question.id);
    const selected = given?.selectedOptionIndex ?? null;
    const isCorrect =
      selected !== null &&
      row.question.correctOptionIndex !== null &&
      selected === row.question.correctOptionIndex;
    if (isCorrect) score += row.marks;
    const chapter = row.chapterName;
    breakdown[chapter] ??= { correct: 0, total: 0, accuracy: 0 };
    breakdown[chapter].total += 1;
    if (isCorrect) breakdown[chapter].correct += 1;

    await db
      .insert(mockAnswers)
      .values({
        attemptId: attempt.id,
        questionId: row.question.id,
        selectedOptionIndex: selected,
        isCorrect,
        flagged: Boolean(given?.flagged),
      })
      .onConflictDoUpdate({
        target: [mockAnswers.attemptId, mockAnswers.questionId],
        set: {
          selectedOptionIndex: selected,
          isCorrect,
          flagged: Boolean(given?.flagged),
        },
      });

    review.push({
      questionId: row.question.id,
      chapterName: chapter,
      stemEn: row.question.stemEn,
      stemUr: row.question.stemUr,
      stemAr: row.question.stemAr,
      optionsEn: row.question.optionsEn,
      optionsUr: row.question.optionsUr,
      optionsAr: row.question.optionsAr,
      selectedOptionIndex: selected,
      correctOptionIndex: row.question.correctOptionIndex,
      isCorrect,
      explanationEn: row.question.explanationEn,
      explanationAr: row.question.explanationAr,
      marks: row.marks,
    });
  }

  for (const key of Object.keys(breakdown)) {
    breakdown[key].accuracy = Math.round((breakdown[key].correct / breakdown[key].total) * 100);
  }

  const totalMarks = exam?.totalMarks ?? qRows.reduce((s, r) => s + r.marks, 0);
  const percentage = totalMarks === 0 ? 0 : Number(((score / totalMarks) * 100).toFixed(2));
  const timeSpentSeconds =
    body.timeSpentSeconds ??
    Math.max(0, Math.round((Date.now() - attempt.startedAt.getTime()) / 1000));

  await db
    .update(mockAttempts)
    .set({
      submittedAt: new Date(),
      score,
      totalMarks,
      percentage: String(percentage),
      timeSpentSeconds,
      breakdownJson: breakdown,
    })
    .where(eq(mockAttempts.id, attempt.id));

  return json({
    result: {
      attemptId: attempt.id,
      score,
      totalMarks,
      percentage,
      timeSpentSeconds,
      breakdown,
      review,
      studentName: attempt.studentName,
      examTitle: exam?.title,
      language: exam?.language ?? "en",
    },
  });
}
