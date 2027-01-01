import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, countries, curricula, questionAnswers, questions, questionTypes, subjects } from "@/db/schema";
import { marketRegion } from "@/lib/catalog-refs";
import { mapQuestion } from "@/lib/questions";
import { visibleQuestionsFilter, type QuestionViewer } from "@/lib/question-visibility";
import type { Medium, PaperDTO, QuestionDTO, QuestionType } from "@/lib/types";

export type BuilderExportBody = {
  title?: string;
  curriculumId?: string;
  subjectId?: string;
  medium?: Medium;
  layoutMode?: "1-P" | "2-P";
  watermarkText?: string | null;
  showAnswerKey?: boolean;
  showOmrSheet?: boolean;
  questionIds?: string[];
  questions?: Array<Partial<QuestionDTO> & { questionType?: QuestionType; stemEn?: string; marks?: number; marksOverride?: number | null }>;
  headerJson?: Record<string, string> | null;
  setCount?: number;
  orPairing?: boolean;
  answerSpace?: string;
  twoUp?: boolean;
  showQr?: boolean;
  studioJson?: Record<string, unknown> | null;
};

function asMedium(value: unknown): Medium {
  return value === "ur" || value === "ar" || value === "dual_en_ur" || value === "dual_en_ar" ? value : "en";
}

function inlineQuestions(rows: NonNullable<BuilderExportBody["questions"]>) {
  return rows
    .map((row, index) => {
      const questionType: QuestionType =
        row.questionType === "short" || row.questionType === "long" || row.questionType === "numerical" || row.questionType === "example"
          ? row.questionType
          : "mcq";
      const marks = Number(row.marksOverride ?? row.marks ?? (questionType === "long" ? 5 : questionType === "short" ? 2 : 1));
      const question: QuestionDTO & { sortOrder: number; marksOverride: number | null } = {
        id: String(row.id || `inline-${index + 1}`),
        chapterId: String(row.chapterId || "inline"),
        curriculumId: String(row.curriculumId || "inline"),
        questionType,
        difficulty: row.difficulty === "easy" || row.difficulty === "hard" ? row.difficulty : "medium",
        marks: Number.isFinite(marks) && marks > 0 ? marks : 1,
        stemEn: String(row.stemEn ?? ""),
        stemUr: row.stemUr ?? null,
        stemAr: row.stemAr ?? null,
        optionsEn: Array.isArray(row.optionsEn) ? row.optionsEn : null,
        optionsUr: Array.isArray(row.optionsUr) ? row.optionsUr : null,
        optionsAr: Array.isArray(row.optionsAr) ? row.optionsAr : null,
        correctOptionIndex:
          row.correctOptionIndex === 0 || row.correctOptionIndex === 1 || row.correctOptionIndex === 2 || row.correctOptionIndex === 3
            ? row.correctOptionIndex
            : null,
        answerKeyEn: row.answerKeyEn ?? null,
        answerKeyUr: row.answerKeyUr ?? null,
        answerKeyAr: row.answerKeyAr ?? null,
        explanationEn: row.explanationEn ?? null,
        explanationAr: row.explanationAr ?? null,
        boardTag: row.boardTag ?? null,
        isCustom: true,
        chapterName: row.chapterName,
        chapterNumber: row.chapterNumber,
        sortOrder: index,
        marksOverride: Number.isFinite(marks) && marks > 0 ? marks : 1,
      };
      return question;
    })
    .filter((question) => question.stemEn.trim() || (question.stemUr ?? "").trim());
}

export async function assembleBuilderPaper(
  body: BuilderExportBody,
  viewer: QuestionViewer = null,
): Promise<{ paper: PaperDTO } | { error: string; status: number }> {
  const inline = Array.isArray(body.questions) ? inlineQuestions(body.questions) : [];
  if (inline.length) {
    const paper: PaperDTO = {
      id: "studio-preview",
      title: String(body.title || "Untitled paper"),
      curriculumId: String(body.curriculumId || "inline"),
      subjectId: String(body.subjectId || "inline"),
      medium: asMedium(body.medium),
      layoutMode: body.layoutMode === "2-P" ? "2-P" : "1-P",
      watermarkText: body.watermarkText ?? null,
      showAnswerKey: Boolean(body.showAnswerKey),
      showOmrSheet: Boolean(body.showOmrSheet),
      totalMarks: inline.reduce((sum, question) => sum + (question.marksOverride ?? question.marks), 0),
      status: "draft",
      headerJson: body.headerJson ?? null,
      setCount: Number(body.setCount ?? 4),
      orPairing: Boolean(body.orPairing),
      answerSpace: body.answerSpace ?? "standard",
      twoUp: Boolean(body.twoUp),
      showQr: body.showQr !== false,
      studioJson: body.studioJson ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      curriculumName: body.headerJson?.subjectLabel,
      subjectName: body.headerJson?.subjectLabel,
      questions: inline,
    };
    return { paper };
  }

  const questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds : [];
  if (!body.title || !body.curriculumId || !body.subjectId || !questionIds.length) {
    return { error: "Assemble a paper before downloading.", status: 400 };
  }

  const rows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      answer: questionAnswers,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .where(and(inArray(questions.id, questionIds), visibleQuestionsFilter(viewer)));
  const byId = new Map(rows.map((row) => [row.question.id, row]));
  const ordered = questionIds.map((id) => byId.get(id)).filter((row): row is NonNullable<typeof row> => Boolean(row));
  if (!ordered.length) return { error: "No questions found for this paper", status: 404 };

  const curriculum = (await db.select().from(curricula).where(eq(curricula.id, body.curriculumId)).limit(1))[0];
  const country = curriculum
    ? (await db.select().from(countries).where(eq(countries.id, curriculum.countryId)).limit(1))[0]
    : null;
  const subject = (await db.select().from(subjects).where(eq(subjects.id, body.subjectId)).limit(1))[0];
  const paper: PaperDTO = {
    id: "studio-preview",
    title: String(body.title),
    curriculumId: String(body.curriculumId),
    subjectId: String(body.subjectId),
    medium: asMedium(body.medium ?? "en"),
    layoutMode: body.layoutMode ?? "1-P",
    watermarkText: body.watermarkText ?? null,
    showAnswerKey: Boolean(body.showAnswerKey),
    showOmrSheet: Boolean(body.showOmrSheet),
    totalMarks: ordered.reduce((sum, row) => sum + row.question.marks, 0),
    status: "draft",
    headerJson: body.headerJson ?? null,
    setCount: Number(body.setCount ?? 1),
    orPairing: Boolean(body.orPairing),
    answerSpace: body.answerSpace ?? "standard",
    twoUp: Boolean(body.twoUp),
    showQr: body.showQr !== false,
    studioJson: body.studioJson ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    curriculumName: curriculum?.nameEn,
    subjectName: subject?.nameEn,
    region: marketRegion(country?.isoCode),
    questions: ordered.map((row, index) => ({
      ...mapQuestion({
        question: row.question,
        questionType: row.questionType as QuestionType,
        answer: row.answer,
        chapterName: row.chapterName,
        chapterNumber: row.chapterNumber,
      }),
      sortOrder: index,
      marksOverride: row.question.marks,
    })),
  };
  return { paper };
}

export function parseSetLabel(value: string | null | undefined): "A" | "B" | "C" | "D" {
  return value === "B" || value === "C" || value === "D" ? value : "A";
}

export function parseMedium(value: string | null | undefined, fallback: Medium = "en"): Medium {
  return value === "ur" || value === "ar" || value === "dual_en_ur" || value === "dual_en_ar" || value === "en" ? value : fallback;
}
