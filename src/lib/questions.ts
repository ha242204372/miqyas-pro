import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, countries, curricula, grades, questionAnswers, questions, questionTypes, subjects } from "@/db/schema";
import { marketRegionSql, questionTypeId } from "./catalog-refs";
import { resolveAnswer } from "./question-answers";
import type { QuestionDTO, QuestionType } from "./types";
import { mediumNeedsArabicText, mediumNeedsUrduText, type TypeCounts } from "./builder-availability";
import { visibleQuestionsFilter, type QuestionViewer } from "./question-visibility";
import { questionSourceLabel } from "./question-source";

export function mapQuestion(row: {
  question: typeof questions.$inferSelect;
  questionType: QuestionType;
  chapterName?: string | null;
  chapterNumber?: number | null;
  subjectName?: string | null;
  curriculumName?: string | null;
  region?: "PK" | "GCC" | null;
  smartSyllabusStatus?: "included" | "partial" | "excluded" | null;
  answer?: typeof questionAnswers.$inferSelect | null;
}): QuestionDTO {
  const q = row.question;
  const answer = resolveAnswer(q, row.answer);
  return {
    id: q.id,
    chapterId: q.chapterId,
    curriculumId: q.curriculumId,
    questionType: row.questionType,
    difficulty: q.difficulty,
    marks: q.marks,
    stemEn: q.stemEn,
    stemUr: q.stemUr,
    stemAr: q.stemAr,
    optionsEn: q.optionsEn,
    optionsUr: q.optionsUr,
    optionsAr: q.optionsAr,
    correctOptionIndex: answer.correctOptionIndex,
    answerKeyEn: answer.answerKeyEn,
    answerKeyUr: answer.answerKeyUr,
    answerKeyAr: answer.answerKeyAr,
    explanationEn: answer.explanationEn,
    explanationUr: answer.explanationUr ?? null,
    explanationAr: answer.explanationAr,
    boardTag: q.boardTag,
    isCustom: q.isCustom,
    ownerScope: q.ownerScope,
    sourceLabel: questionSourceLabel(q),
    sloId: q.sloId,
    syllabusTags: q.syllabusTags ?? [],
    chapterName: row.chapterName ?? undefined,
    chapterNumber: row.chapterNumber ?? undefined,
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
  offset?: number;
  viewer?: QuestionViewer;
}) {
  const conditions = questionConditions(filters);

  const rows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      answer: questionAnswers,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
      smartSyllabusStatus: chapters.smartSyllabusStatus,
      subjectName: subjects.nameEn,
      curriculumName: curricula.nameEn,
      region: marketRegionSql,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(questions.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .where(and(visibleQuestionsFilter(filters.viewer ?? null), ...(conditions.length ? conditions : [])))
    .orderBy(asc(chapters.sortOrder), asc(questions.stemEn), asc(questions.id))
    .limit(filters.limit ?? 200)
    .offset(Math.max(0, filters.offset ?? 0));

  return rows.map((row) =>
    mapQuestion({
      ...row,
      questionType: row.questionType as QuestionType,
      region: row.region,
    }),
  );
}

type QuestionFilters = {
  region?: string | null;
  curriculumId?: string | null;
  subjectId?: string | null;
  chapterId?: string | null;
  chapterIds?: string[];
  type?: string | null;
  difficulty?: string | null;
  search?: string | null;
  syllabusTag?: string | null;
  viewer?: QuestionViewer;
};

function questionConditions(filters: QuestionFilters) {
  const conditions = [];
  if (filters.curriculumId) conditions.push(eq(questions.curriculumId, filters.curriculumId));
  if (filters.chapterId) conditions.push(eq(questions.chapterId, filters.chapterId));
  if (filters.chapterIds?.length) conditions.push(inArray(questions.chapterId, filters.chapterIds));
  if (filters.subjectId) conditions.push(eq(subjects.id, filters.subjectId));
  if (filters.region === "PK" || filters.region === "GCC") {
    conditions.push(sql`${marketRegionSql} = ${filters.region}`);
  }
  if (
    filters.type === "mcq" ||
    filters.type === "short" ||
    filters.type === "long" ||
    filters.type === "numerical" ||
    filters.type === "example"
  ) {
    conditions.push(eq(questionTypes.code, filters.type));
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
  return conditions;
}

function mediumTextCondition(medium?: string | null) {
  if (mediumNeedsUrduText(medium)) {
    return sql`nullif(btrim(${questions.stemUr}), '') is not null`;
  }
  if (mediumNeedsArabicText(medium)) {
    return sql`nullif(btrim(${questions.stemAr}), '') is not null`;
  }
  return null;
}

export async function countChapterAvailability(filters: {
  curriculumId: string;
  subjectId: string;
  medium?: string | null;
  viewer?: QuestionViewer;
}) {
  const conditions = [
    eq(questions.curriculumId, filters.curriculumId),
    eq(subjects.id, filters.subjectId),
    visibleQuestionsFilter(filters.viewer ?? null),
  ];
  const medium = mediumTextCondition(filters.medium);
  if (medium) conditions.push(medium);

  const rows = await db
    .select({
      chapterId: questions.chapterId,
      mcq: sql<number>`count(*) filter (where ${questionTypes.code} = 'mcq')::int`,
      short: sql<number>`count(*) filter (where ${questionTypes.code} = 'short')::int`,
      long: sql<number>`count(*) filter (where ${questionTypes.code} = 'long')::int`,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .where(and(...conditions))
    .groupBy(questions.chapterId);

  const chaptersById: Record<string, TypeCounts> = {};
  for (const row of rows) {
    chaptersById[row.chapterId] = { mcq: row.mcq, short: row.short, long: row.long };
  }
  return chaptersById;
}

export async function countQuestions(filters: QuestionFilters) {
  const conditions = questionConditions(filters);
  const rows = await db
    .select({
      total: sql<number>`count(*)::int`,
      mcq: sql<number>`count(*) filter (where ${questionTypes.code} = 'mcq')::int`,
      short: sql<number>`count(*) filter (where ${questionTypes.code} = 'short')::int`,
      long: sql<number>`count(*) filter (where ${questionTypes.code} = 'long')::int`,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(questions.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .where(and(visibleQuestionsFilter(filters.viewer ?? null), ...(conditions.length ? conditions : [])));
  return rows[0] ?? { total: 0, mcq: 0, short: 0, long: 0 };
}

export { questionTypeId };
