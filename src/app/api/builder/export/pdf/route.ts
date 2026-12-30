import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, countries, curricula, questionAnswers, questions, questionTypes, subjects } from "@/db/schema";
import { marketRegion } from "@/lib/catalog-refs";
import { eq } from "drizzle-orm";
import { getBranding } from "@/lib/branding";
import { error, readJson, withUser } from "@/lib/http";
import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import { dropPaperPreview, storePaperPreview } from "@/lib/paper-preview-store";
import type { PaperSetLabel } from "@/lib/paper-sets";
import { mapQuestion } from "@/lib/questions";
import type { PaperDTO } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds : [];
  if (!body.title || !body.curriculumId || !body.subjectId || !questionIds.length) {
    return error("Assemble a paper before downloading a PDF.");
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") === "key" ? "key" : "paper";
  const requestedSet = url.searchParams.get("set");
  const setLabel: PaperSetLabel = requestedSet === "B" || requestedSet === "C" || requestedSet === "D" ? requestedSet : "A";
  const omrParam = url.searchParams.get("omr");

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
    .where(inArray(questions.id, questionIds));
  const byId = new Map(rows.map((row) => [row.question.id, row]));
  const ordered = questionIds.map((id) => byId.get(id)).filter((row): row is NonNullable<typeof row> => Boolean(row));
  if (!ordered.length) return error("No questions found for this paper", 404);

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
    medium: body.medium ?? "en",
    layoutMode: body.layoutMode ?? "1-P",
    watermarkText: body.watermarkText ?? null,
    showAnswerKey: Boolean(body.showAnswerKey),
    showOmrSheet: mode === "paper" && (omrParam === null ? Boolean(body.showOmrSheet) : omrParam === "1"),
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
        questionType: row.questionType as import("@/lib/types").QuestionType,
        answer: row.answer,
        chapterName: row.chapterName,
        chapterNumber: row.chapterNumber,
      }),
      sortOrder: index,
      marksOverride: row.question.marks,
    })),
  };

  const branding = await getBranding(auth.user.instituteId);
  const token = storePaperPreview(paper);
  const printUrl = new URL(`/papers/preview/${token}/print`, url.origin);
  printUrl.searchParams.set("mode", mode);
  printUrl.searchParams.set("set", setLabel);
  printUrl.searchParams.set("omr", paper.showOmrSheet ? "1" : "0");

  let bytes: Buffer | null = null;
  try {
    const browser = await findPdfBrowser();
    if (browser) {
      try {
        bytes = await renderUrlToPdf(printUrl.toString(), browser);
      } catch {
        bytes = null;
      }
    }
    if (!bytes) {
      bytes = await renderPaperPdfFallback({
        paper,
        mode,
        setLabel,
        instituteName: branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy",
        instituteAddress: branding.address,
      });
    }
  } finally {
    dropPaperPreview(token);
  }
  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  try {
    bytes = await stampMiqyasPaperPdf(bytes, paper, mode, setLabel);
  } catch {
    return error("PDF export did not produce a valid PDF", 500);
  }
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  const filename = `${paper.title.replace(/[^\w\-]+/g, "_")}${mode === "key" ? "_answer_key" : ""}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
