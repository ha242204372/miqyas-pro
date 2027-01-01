import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, mockExamQuestions, questionTypes, questions } from "@/db/schema";
import { mapQuestion } from "@/lib/questions";
import { institutePaperFilter } from "@/lib/question-visibility";
import { stripQuestionAnswers } from "@/lib/strip-answers";
import type { QuestionDTO, QuestionType } from "@/lib/types";

export async function loadMockQuestions(mockExamId: string, shuffle = false, instituteId?: string | null) {
  const qRows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      sortOrder: mockExamQuestions.sortOrder,
      marks: mockExamQuestions.marks,
      chapterName: chapters.nameEn,
    })
    .from(mockExamQuestions)
    .innerJoin(questions, eq(mockExamQuestions.questionId, questions.id))
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .where(and(eq(mockExamQuestions.mockExamId, mockExamId), institutePaperFilter(instituteId)));

  let items = qRows
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((row) => ({
      ...stripQuestionAnswers(
        mapQuestion({
          question: row.question,
          questionType: row.questionType as QuestionType,
          chapterName: row.chapterName,
        }),
      ),
      marks: row.marks,
    })) as (QuestionDTO & { marks: number })[];

  if (shuffle) items = [...items].sort(() => Math.random() - 0.5);
  return items;
}
