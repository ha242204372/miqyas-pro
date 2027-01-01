import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, countries, curricula, mockExamQuestions, mockExams, questions, questionTypes } from "@/db/schema";
import { marketRegionSql } from "@/lib/catalog-refs";
import type { QuestionType } from "@/lib/types";
import { error, json } from "@/lib/http";
import { mapQuestion } from "@/lib/questions";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const rows = await db
    .select({ exam: mockExams, curriculumName: curricula.nameEn, region: marketRegionSql })
    .from(mockExams)
    .innerJoin(curricula, eq(mockExams.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .where(eq(mockExams.id, id))
    .limit(1);
  if (!rows[0] || !rows[0].exam.isActive) return error("Mock exam not found", 404);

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
    .where(eq(mockExamQuestions.mockExamId, id));

  let items = qRows
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((r) => {
      const safe: Record<string, unknown> = {
        ...mapQuestion({
          question: r.question,
          questionType: r.questionType as QuestionType,
          chapterName: r.chapterName,
        }),
        marks: r.marks,
      };
      delete safe.correctOptionIndex;
      delete safe.answerKeyEn;
      delete safe.answerKeyUr;
      delete safe.answerKeyAr;
      delete safe.explanationEn;
      delete safe.explanationUr;
      delete safe.explanationAr;
      return safe;
    });

  if (rows[0].exam.shuffleQuestions) {
    items = [...items].sort(() => Math.random() - 0.5);
  }

  return json({
    exam: {
      id: rows[0].exam.id,
      title: rows[0].exam.title,
      language: rows[0].exam.language,
      durationMinutes: rows[0].exam.durationMinutes,
      totalMarks: rows[0].exam.totalMarks,
      accessCode: rows[0].exam.accessCode,
      curriculumName: rows[0].curriculumName,
      region: rows[0].region,
    },
    questions: items,
  });
}
