import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, questions, subjects } from "@/db/schema";
import type { QuestionDTO } from "./types";

export function mapQuestion(row: {
  question: typeof questions.$inferSelect;
  chapterName?: string | null;
  subjectName?: string | null;
  curriculumName?: string | null;
  region?: "PK" | "GCC" | null;
  smartSyllabusStatus?: "included" | "partial" | "excluded" | null;
}): QuestionDTO {
  const q = row.question;
  return {
    id: q.id,
    chapterId: q.chapterId,
    curriculumId: q.curriculumId,
    questionType: q.questionType,
    difficulty: q.difficulty,
    marks: q.marks,
    stemEn: q.stemEn,
    stemUr: q.stemUr,
    stemAr: q.stemAr,
    optionsEn: q.optionsEn,
    optionsUr: q.optionsUr,
    optionsAr: q.optionsAr,
    correctOptionIndex: q.correctOptionIndex,
    answerKeyEn: q.answerKeyEn,
    answerKeyUr: q.answerKeyUr,
    answerKeyAr: q.answerKeyAr,
    explanationEn: q.explanationEn,
    explanationAr: q.explanationAr,
    boardTag: q.boardTag,
    isCustom: q.isCustom,
    sloId: q.sloId,
    syllabusTags: q.syllabusTags ?? [],
    chapterName: row.chapterName ?? undefined,
    smartSyllabusStatus: row.question.smartSyllabusStatus ?? row.smartSyllabusStatus ?? undefined,
    smartSyllabus2027: row.question.smartSyllabus2027,
    subjectName: row.subjectName ?? undefined,
    curriculumName: row.curriculumName ?? undefined,
    region: row.region ?? undefined,
  };
}

export async function queryQuestions(filters: {
  region?: string | null;
  curriculumId?: string | null;
  subjectId?: string | null;
  chapterId?: string | null;
  chapterIds?: string[];
  type?: string | null;
  difficulty?: string | null;
  search?: string | null;
  syllabusTag?: string | null;
  limit?: number;
}) {
  const conditions = [];
  if (filters.curriculumId) conditions.push(eq(questions.curriculumId, filters.curriculumId));
  if (filters.chapterId) conditions.push(eq(questions.chapterId, filters.chapterId));
  if (filters.chapterIds?.length) conditions.push(inArray(questions.chapterId, filters.chapterIds));
  if (filters.subjectId) conditions.push(eq(subjects.id, filters.subjectId));
  if (filters.region === "PK" || filters.region === "GCC") {
    conditions.push(eq(curricula.region, filters.region));
  }
  if (filters.type === "mcq" || filters.type === "short" || filters.type === "long") {
    conditions.push(eq(questions.questionType, filters.type));
  }
  if (
    filters.difficulty === "easy" ||
    filters.difficulty === "medium" ||
    filters.difficulty === "hard"
  ) {
    conditions.push(eq(questions.difficulty, filters.difficulty));
  }
  if (filters.syllabusTag) {
    conditions.push(sql`${filters.syllabusTag} = ANY(${questions.syllabusTags})`);
  }
  if (filters.search) {
    const term = `%${filters.search}%`;
    conditions.push(
      or(
        ilike(questions.stemEn, term),
        ilike(questions.stemUr, term),
        ilike(questions.stemAr, term),
      )!,
    );
  }

  const rows = await db
    .select({
      question: questions,
      chapterName: chapters.nameEn,
      smartSyllabusStatus: chapters.smartSyllabusStatus,
      subjectName: subjects.nameEn,
      curriculumName: curricula.nameEn,
      region: curricula.region,
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(questions.curriculumId, curricula.id))
    .where(conditions.length ? and(...conditions) : sql`true`)
    .limit(filters.limit ?? 200);

  return rows.map(mapQuestion);
}
