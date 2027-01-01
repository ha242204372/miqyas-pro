import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  countries,
  curricula,
  mockExams,
  paperQuestions,
  papers,
  questionAnswers,
  questions,
  questionTypes,
  subjects,
} from "@/db/schema";
import { marketRegionSql } from "./catalog-refs";
import { mapQuestion } from "./questions";
import { institutePaperFilter } from "./question-visibility";
import type { PaperDTO, QuestionType } from "./types";

export async function getPaperById(id: string, instituteId?: string): Promise<PaperDTO | null> {
  const conditions = [eq(papers.id, id)];
  if (instituteId) conditions.push(eq(papers.instituteId, instituteId));
  const rows = await db
    .select({
      paper: papers,
      curriculumName: curricula.nameEn,
      subjectName: subjects.nameEn,
      region: marketRegionSql,
    })
    .from(papers)
    .innerJoin(curricula, eq(papers.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .innerJoin(subjects, eq(papers.subjectId, subjects.id))
    .where(and(...conditions))
    .limit(1);
  if (!rows[0]) return null;

  const qRows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      answer: questionAnswers,
      sortOrder: paperQuestions.sortOrder,
      marksOverride: paperQuestions.marksOverride,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
    })
    .from(paperQuestions)
    .innerJoin(questions, eq(paperQuestions.questionId, questions.id))
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .where(and(eq(paperQuestions.paperId, id), institutePaperFilter(instituteId)));

  const paper = rows[0].paper;
  return {
    id: paper.id,
    title: paper.title,
    curriculumId: paper.curriculumId,
    subjectId: paper.subjectId,
    medium: paper.medium,
    layoutMode: paper.layoutMode,
    watermarkText: paper.watermarkText,
    showAnswerKey: paper.showAnswerKey,
    showOmrSheet: paper.showOmrSheet,
    totalMarks: paper.totalMarks,
    status: paper.status,
    headerJson: paper.headerJson,
    setCount: paper.setCount,
    orPairing: paper.orPairing,
    answerSpace: paper.answerSpace,
    twoUp: paper.twoUp,
    showRubric: paper.showRubric,
    showQr: paper.showQr,
    studioJson: paper.studioJson,
    createdAt: paper.createdAt.toISOString(),
    updatedAt: paper.updatedAt.toISOString(),
    curriculumName: rows[0].curriculumName,
    subjectName: rows[0].subjectName,
    region: rows[0].region,
    questions: qRows
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((r) => ({
        ...mapQuestion({
          question: r.question,
          questionType: r.questionType as QuestionType,
          answer: r.answer,
          chapterName: r.chapterName,
          chapterNumber: r.chapterNumber,
        }),
        sortOrder: r.sortOrder,
        marksOverride: r.marksOverride,
      })),
  };
}

export async function listPapers(instituteId: string) {
  const rows = await db
    .select({
      paper: papers,
      curriculumName: curricula.nameEn,
      subjectName: subjects.nameEn,
      region: marketRegionSql,
    })
    .from(papers)
    .innerJoin(curricula, eq(papers.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .innerJoin(subjects, eq(papers.subjectId, subjects.id))
    .where(eq(papers.instituteId, instituteId))
    .orderBy(desc(papers.updatedAt));

  const mocks = await db
    .select({ id: mockExams.id, paperId: mockExams.paperId })
    .from(mockExams)
    .where(eq(mockExams.instituteId, instituteId));
  const mockByPaper = new Map(mocks.filter((row) => row.paperId).map((row) => [row.paperId as string, row.id]));
  const paperIds = rows.map((row) => row.paper.id);
  const countRows = paperIds.length
    ? await db
        .select({
          paperId: paperQuestions.paperId,
          questionType: questionTypes.code,
        })
        .from(paperQuestions)
        .innerJoin(questions, eq(paperQuestions.questionId, questions.id))
        .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
        .where(inArray(paperQuestions.paperId, paperIds))
    : [];
  const countsByPaper = new Map<string, { mcq: number; short: number; long: number }>();
  for (const row of countRows) {
    const current = countsByPaper.get(row.paperId) ?? { mcq: 0, short: 0, long: 0 };
    if (row.questionType === "mcq") current.mcq += 1;
    if (row.questionType === "short") current.short += 1;
    if (row.questionType === "long") current.long += 1;
    countsByPaper.set(row.paperId, current);
  }

  return rows.map((r) => ({
    id: r.paper.id,
    title: r.paper.title,
    curriculumId: r.paper.curriculumId,
    subjectId: r.paper.subjectId,
    medium: r.paper.medium,
    layoutMode: r.paper.layoutMode,
    watermarkText: r.paper.watermarkText,
    showAnswerKey: r.paper.showAnswerKey,
    showOmrSheet: r.paper.showOmrSheet,
    totalMarks: r.paper.totalMarks,
    status: r.paper.status,
    headerJson: r.paper.headerJson,
    createdAt: r.paper.createdAt.toISOString(),
    updatedAt: r.paper.updatedAt.toISOString(),
    curriculumName: r.curriculumName,
    subjectName: r.subjectName,
    region: r.region,
    mockExamId: mockByPaper.get(r.paper.id) ?? null,
    counts: countsByPaper.get(r.paper.id) ?? { mcq: 0, short: 0, long: 0 },
  }));
}
