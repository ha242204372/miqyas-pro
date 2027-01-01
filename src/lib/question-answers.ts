import { eq } from "drizzle-orm";
import { db } from "@/db";
import { questionAnswers, questions } from "@/db/schema";

export type AnswerFields = {
  correctOptionIndex: number | null;
  answerKeyEn: string | null;
  answerKeyUr: string | null;
  answerKeyAr: string | null;
  explanationEn: string | null;
  explanationUr?: string | null;
  explanationAr: string | null;
};

export function optionLetter(index: number | null | undefined) {
  if (index === 0) return "A";
  if (index === 1) return "B";
  if (index === 2) return "C";
  if (index === 3) return "D";
  return null;
}

export function resolveAnswer(
  question: {
    correctOptionIndex: number | null;
    answerKeyEn: string | null;
    answerKeyUr: string | null;
    answerKeyAr: string | null;
    explanationEn: string | null;
    explanationAr: string | null;
  },
  answer?: {
    correctOptionIndex: number | null;
    answerKeyEn: string | null;
    answerKeyUr: string | null;
    answerKeyAr: string | null;
    explanationEn: string | null;
    explanationUr: string | null;
    explanationAr: string | null;
  } | null,
): AnswerFields {
  return {
    correctOptionIndex: answer?.correctOptionIndex ?? question.correctOptionIndex,
    answerKeyEn: answer?.answerKeyEn ?? question.answerKeyEn,
    answerKeyUr: answer?.answerKeyUr ?? question.answerKeyUr,
    answerKeyAr: answer?.answerKeyAr ?? question.answerKeyAr,
    explanationEn: answer?.explanationEn ?? question.explanationEn,
    explanationUr: answer?.explanationUr ?? null,
    explanationAr: answer?.explanationAr ?? question.explanationAr,
  };
}

export async function upsertQuestionAnswer(
  questionId: string,
  values: {
    correctOptionIndex?: number | null;
    answerKeyEn?: string | null;
    answerKeyUr?: string | null;
    answerKeyAr?: string | null;
    explanationEn?: string | null;
    explanationUr?: string | null;
    explanationAr?: string | null;
  },
) {
  const payload = {
    questionId,
    correctOptionIndex: values.correctOptionIndex ?? null,
    correctOptionLetter: optionLetter(values.correctOptionIndex ?? null),
    answerKeyEn: values.answerKeyEn ?? null,
    answerKeyUr: values.answerKeyUr ?? null,
    answerKeyAr: values.answerKeyAr ?? null,
    explanationEn: values.explanationEn ?? null,
    explanationUr: values.explanationUr ?? null,
    explanationAr: values.explanationAr ?? null,
    updatedAt: new Date(),
  };
  const existing = (
    await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, questionId)).limit(1)
  )[0];
  if (!existing) {
    await db.insert(questionAnswers).values(payload);
    return;
  }
  await db.update(questionAnswers).set(payload).where(eq(questionAnswers.id, existing.id));
}

export async function backfillMissingQuestionAnswers() {
  const rows = await db.select().from(questions);
  for (const q of rows) {
    const existing = (
      await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, q.id)).limit(1)
    )[0];
    if (existing) continue;
    await upsertQuestionAnswer(q.id, {
      correctOptionIndex: q.correctOptionIndex,
      answerKeyEn: q.answerKeyEn,
      answerKeyUr: q.answerKeyUr,
      answerKeyAr: q.answerKeyAr,
      explanationEn: q.explanationEn,
      explanationAr: q.explanationAr,
    });
  }
}
