import { and, count, desc, eq, gte, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  curricula,
  grades,
  importBatches,
  importDrafts,
  importJobs,
  mockAttempts,
  mockExams,
  papers,
  questions,
  subjects,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { loadQuestionViewer, visibleQuestionsFilter } from "@/lib/question-visibility";

function sourceOf(fileName: string) {
  const name = fileName.toLowerCase();
  if (/\.(png|jpe?g|webp)$/.test(name) || name.includes("scan")) return "scan";
  if (/\.(docx|xlsx|xls|csv|txt)$/.test(name)) return "office";
  return "pdf";
}

export async function loadDashboardData(user: SessionUser) {
  const viewer = await loadQuestionViewer(user);
  const visible = visibleQuestionsFilter(viewer);
  const student = user.role === "student";

  const [questionCount] = await db.select({ value: count() }).from(questions).where(visible);
  const paperWhere = user.role === "teacher" ? and(eq(papers.instituteId, user.instituteId), eq(papers.createdBy, user.id)) : eq(papers.instituteId, user.instituteId);
  const [paperCount] = await db.select({ value: count() }).from(papers).where(paperWhere);
  const [mockCount] = await db
    .select({ value: count() })
    .from(mockExams)
    .where(and(eq(mockExams.instituteId, user.instituteId), eq(mockExams.isActive, true)));
  const [attemptCount] = await db
    .select({ value: count() })
    .from(mockAttempts)
    .innerJoin(mockExams, eq(mockAttempts.mockExamId, mockExams.id))
    .where(and(eq(mockExams.instituteId, user.instituteId), isNotNull(mockAttempts.submittedAt)));
  const [writingCount] = await db
    .select({ value: count() })
    .from(mockAttempts)
    .innerJoin(mockExams, eq(mockAttempts.mockExamId, mockExams.id))
    .where(and(eq(mockExams.instituteId, user.instituteId), isNull(mockAttempts.submittedAt)));

  const monthRows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${questions.createdAt}), 'YYYY-MM')`,
      grade: grades.nameEn,
      curriculum: curricula.slug,
      value: count(),
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(questions.curriculumId, curricula.id))
    .where(and(visible, gte(questions.createdAt, sql`now() - interval '7 months'`)))
    .groupBy(sql`date_trunc('month', ${questions.createdAt})`, grades.nameEn, curricula.slug);

  const batches = student
    ? []
    : await db
        .select({
          id: importBatches.id,
          fileName: importBatches.fileName,
          rowCount: importBatches.rowCount,
          createdAt: importBatches.createdAt,
          removedAt: importBatches.removedAt,
          createdBy: importBatches.createdBy,
        })
        .from(importBatches)
        .where(user.role === "teacher" ? eq(importBatches.createdBy, user.id) : sql`true`)
        .orderBy(desc(importBatches.createdAt))
        .limit(40);

  const split = { pdf: 0, office: 0, scan: 0 };
  for (const batch of batches) split[sourceOf(batch.fileName)] += 1;

  const recentPapers = await db
    .select({ id: papers.id, title: papers.title, createdAt: papers.createdAt, createdBy: papers.createdBy })
    .from(papers)
    .where(paperWhere)
    .orderBy(desc(papers.createdAt))
    .limit(5);

  const runningMocks = await db
    .select({
      id: mockExams.id,
      title: mockExams.title,
      durationMinutes: mockExams.durationMinutes,
      createdAt: mockExams.createdAt,
    })
    .from(mockExams)
    .where(and(eq(mockExams.instituteId, user.instituteId), eq(mockExams.isActive, true)))
    .orderBy(desc(mockExams.createdAt))
    .limit(6);

  const studentAttempts = student
    ? await db
        .select({
          id: mockAttempts.id,
          score: mockAttempts.percentage,
          submittedAt: mockAttempts.submittedAt,
          title: mockExams.title,
        })
        .from(mockAttempts)
        .innerJoin(mockExams, eq(mockAttempts.mockExamId, mockExams.id))
        .where(and(eq(mockExams.instituteId, user.instituteId), eq(mockAttempts.studentEmail, user.email)))
        .orderBy(desc(mockAttempts.startedAt))
        .limit(8)
    : [];

  const needsFix = student
    ? 0
    : (
        await db
          .select({ value: count() })
          .from(importDrafts)
          .innerJoin(importJobs, eq(importDrafts.jobId, importJobs.id))
          .where(and(eq(importJobs.instituteId, user.instituteId), eq(importDrafts.bucket, "needs_fix")))
      )[0]?.value ?? 0;

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const weekBatches = student
    ? []
    : await db
        .select({ id: importBatches.id })
        .from(importBatches)
        .where(
          and(
            user.role === "teacher" ? eq(importBatches.createdBy, user.id) : sql`true`,
            gte(importBatches.createdAt, weekAgo),
            isNull(importBatches.removedAt),
          ),
        );
  const importsThisWeek = weekBatches.length;

  const expires = new Date(user.subscriptionExpiresAt);
  const daysRemaining = Math.max(0, Math.ceil((expires.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));

  const scored = studentAttempts.filter((row) => row.submittedAt && row.score !== null);
  const averageScore = scored.length
    ? Math.round(scored.reduce((sum, row) => sum + Number(row.score), 0) / scored.length)
    : null;

  return {
    role: user.role,
    name: user.fullName,
    institute: {
      name: user.instituteName,
      city: user.instituteCity,
      country: user.instituteCountry,
      plan: user.subscriptionPlan,
    },
    metrics: {
      questions: questionCount.value,
      papers: paperCount.value,
      mocksRunning: mockCount.value,
      completedAttempts: attemptCount.value,
      studentsWriting: writingCount.value,
      needsFix,
      importsThisWeek,
      quotaUsed: paperCount.value,
      quotaMax: user.maxPapersQuota,
      daysRemaining,
      averageScore,
      mocksAttempted: scored.length,
      openMocks: mockCount.value,
    },
    chart: monthRows.map((row) => ({
      month: row.month,
      grade: row.grade,
      curriculum: row.curriculum,
      value: Number(row.value),
    })),
    importSplit: split,
    recentImports: batches.map((batch) => ({
      id: batch.id,
      fileName: batch.fileName,
      rowCount: batch.rowCount,
      source: sourceOf(batch.fileName),
      status: batch.removedAt ? "Removed" : "Saved",
      createdAt: batch.createdAt.toISOString(),
    })),
    recentPapers: recentPapers.map((paper) => ({
      id: paper.id,
      title: paper.title,
      createdAt: paper.createdAt.toISOString(),
      mine: paper.createdBy === user.id,
    })),
    runningMocks: runningMocks.map((mock) => ({
      id: mock.id,
      title: mock.title,
      durationMinutes: mock.durationMinutes,
    })),
    studentResults: scored.map((row) => ({
      id: row.id,
      title: row.title,
      score: Number(row.score),
      submittedAt: row.submittedAt?.toISOString() ?? null,
    })),
    empty: {
      practiceAnswered: true,
      dayStreak: true,
      chart: monthRows.length === 0,
      imports: !student && batches.length === 0,
      activity: recentPapers.length === 0 && batches.length === 0,
      mocks: runningMocks.length === 0,
      studentResults: student && scored.length === 0,
    },
  };
}

export type DashboardData = Awaited<ReturnType<typeof loadDashboardData>>;
