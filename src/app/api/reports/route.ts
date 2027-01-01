import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, questionReports, questions, subjects, users } from "@/db/schema";
import { error, json, readJson, withUser } from "@/lib/http";
import { isReportReason } from "@/lib/report-reasons";
import { canReviewReports } from "@/lib/roles";
import { loadQuestionViewer, visibleQuestionsFilter } from "@/lib/question-visibility";

export async function GET(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canReviewReports(auth.user.role)) return error("Only the academy admin can review reports.", 403);

  const status = new URL(request.url).searchParams.get("status");
  const conditions = [eq(questionReports.instituteId, auth.user.instituteId)];
  if (status === "open" || status === "fixed" || status === "dismissed") {
    conditions.push(eq(questionReports.status, status));
  }

  const rows = await db
    .select({
      id: questionReports.id,
      questionId: questionReports.questionId,
      stem: questions.stemEn,
      sourceScreen: questionReports.sourceScreen,
      reason: questionReports.reason,
      details: questionReports.details,
      status: questionReports.status,
      role: questionReports.role,
      reporterName: users.fullName,
      createdAt: questionReports.createdAt,
      chapterName: chapters.nameEn,
      subjectName: subjects.nameEn,
    })
    .from(questionReports)
    .innerJoin(questions, eq(questionReports.questionId, questions.id))
    .innerJoin(users, eq(questionReports.reporterId, users.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .where(and(...conditions))
    .orderBy(desc(questionReports.createdAt));

  return json({
    reports: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    questionId?: string;
    sourceScreen?: string;
    reason?: string;
    details?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const questionId = String(parsed.data.questionId ?? "");
  const reason = String(parsed.data.reason ?? "");
  if (!questionId) return error("questionId is required");
  if (!isReportReason(reason)) return error("Choose a report reason.");

  const viewer = await loadQuestionViewer(auth.user);
  const visible = (
    await db
      .select({ id: questions.id })
      .from(questions)
      .where(and(eq(questions.id, questionId), visibleQuestionsFilter(viewer)))
      .limit(1)
  )[0];
  if (!visible) return error("Not found.", 404);

  const inserted = await db
    .insert(questionReports)
    .values({
      questionId,
      reporterId: auth.user.id,
      role: auth.user.role,
      instituteId: auth.user.instituteId,
      sourceScreen: String(parsed.data.sourceScreen ?? "bank"),
      reason,
      details: parsed.data.details?.trim() || null,
      status: "open",
    })
    .returning();

  return json({ report: inserted[0] }, 201);
}
