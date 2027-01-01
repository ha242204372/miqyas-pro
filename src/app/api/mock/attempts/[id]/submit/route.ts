import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  learningOutcomes,
  mockAnswers,
  mockAttempts,
  mockExamQuestions,
  mockExams,
  questionAnswers,
  questions,
} from "@/db/schema";
import { error, json, readJson, rejectBadUuid } from "@/lib/http";
import { resolveAnswer } from "@/lib/question-answers";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const attempt = (await db.select().from(mockAttempts).where(eq(mockAttempts.id, id)).limit(1))[0];
  if (!attempt) return error("Attempt not found", 404);
  if (attempt.submittedAt) return error("Attempt already submitted", 409);

  const exam = (
    await db.select().from(mockExams).where(eq(mockExams.id, attempt.mockExamId)).limit(1)
  )[0];
  const parsed = await readJson<{
    answers?: { questionId: string; selectedOptionIndex: number | null; flagged?: boolean }[];
    timeSpentSeconds?: number;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;

  const qRows = await db
    .select({
      question: questions,
      answer: questionAnswers,
      marks: mockExamQuestions.marks,
      chapterName: chapters.nameEn,
      sloCode: learningOutcomes.code,
      sloTitle: learningOutcomes.titleEn,
      sloTitleUr: learningOutcomes.titleUr,
      sortOrder: mockExamQuestions.sortOrder,
    })
    .from(mockExamQuestions)
    .innerJoin(questions, eq(mockExamQuestions.questionId, questions.id))
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .leftJoin(learningOutcomes, eq(questions.sloId, learningOutcomes.id))
    .where(eq(mockExamQuestions.mockExamId, attempt.mockExamId));
  qRows.sort((a, b) => a.sortOrder - b.sortOrder);

  const answerMap = new Map((body.answers ?? []).map((a) => [a.questionId, a]));
  let score = 0;
  const breakdown: Record<string, { correct: number; total: number; accuracy: number }> = {};
  const sloBreakdown: Record<string, { code: string; title: string; titleUr: string | null; correct: number; total: number; accuracy: number }> = {};
  const review = [];

  for (const row of qRows) {
    const given = answerMap.get(row.question.id);
    const selected = given?.selectedOptionIndex ?? null;
    const key = resolveAnswer(row.question, row.answer);
    const isCorrect =
      selected !== null &&
      key.correctOptionIndex !== null &&
      selected === key.correctOptionIndex;
    if (isCorrect) score += row.marks;
    const chapter = row.chapterName;
    breakdown[chapter] ??= { correct: 0, total: 0, accuracy: 0 };
    breakdown[chapter].total += 1;
    if (isCorrect) breakdown[chapter].correct += 1;
    const sloKey = row.sloCode || chapter;
    sloBreakdown[sloKey] ??= {
      code: row.sloCode || chapter,
      title: row.sloTitle || chapter,
      titleUr: row.sloTitleUr ?? null,
      correct: 0,
      total: 0,
      accuracy: 0,
    };
    sloBreakdown[sloKey].total += 1;
    if (isCorrect) sloBreakdown[sloKey].correct += 1;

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
      correctOptionIndex: key.correctOptionIndex,
      isCorrect,
      explanationEn: key.explanationEn,
      explanationUr: key.explanationUr ?? null,
      explanationAr: key.explanationAr,
      marks: row.marks,
    });
  }

  for (const key of Object.keys(breakdown)) {
    breakdown[key].accuracy = Math.round((breakdown[key].correct / breakdown[key].total) * 100);
  }
  for (const key of Object.keys(sloBreakdown)) {
    sloBreakdown[key].accuracy = Math.round((sloBreakdown[key].correct / sloBreakdown[key].total) * 100);
  }
  const weakSlos = Object.values(sloBreakdown).filter((s) => s.accuracy < 60);
  const strongSlos = Object.values(sloBreakdown).filter((s) => s.accuracy >= 80);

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
      breakdownJson: { chapters: breakdown, slos: sloBreakdown, weakSlos, strongSlos },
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
      sloBreakdown,
      weakSlos,
      strongSlos,
      review,
      studentName: attempt.studentName,
      examTitle: exam?.title,
      language: exam?.language ?? "en",
    },
  });
}
