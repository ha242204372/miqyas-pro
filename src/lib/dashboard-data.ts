import { and, count, desc, eq, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  curricula,
  grades,
  importBatches,
  importDrafts,
  importFiles,
  importJobs,
  mockAttempts,
  mockExams,
  papers,
  questions,
  subjects,
  users,
} from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { loadQuestionViewer, visibleQuestionsFilter } from "@/lib/question-visibility";
import { importSourceOf } from "@/lib/import-source";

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

  const instituteMemberIds = (
    await db.select({ id: users.id }).from(users).where(eq(users.instituteId, user.instituteId))
  ).map((row) => row.id);
  const instituteBatchFilter = or(
    eq(importBatches.instituteId, user.instituteId),
    and(isNull(importBatches.instituteId), inArray(importBatches.createdBy, instituteMemberIds.length ? instituteMemberIds : ["00000000-0000-0000-0000-000000000000"])),
  );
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
          jobId: importBatches.jobId,
        })
        .from(importBatches)
        .where(user.role === "teacher" ? and(eq(importBatches.createdBy, user.id), instituteBatchFilter) : instituteBatchFilter)
        .orderBy(desc(importBatches.createdAt));

  const jobIds = [...new Set(batches.map((batch) => batch.jobId).filter((id): id is string => Boolean(id)))];
  const jobFiles = jobIds.length
    ? await db
        .select({ jobId: importFiles.jobId, fileName: importFiles.fileName, mimeType: importFiles.mimeType })
        .from(importFiles)
        .where(inArray(importFiles.jobId, jobIds))
    : [];
  const fileByJob = new Map<string, { fileName: string; mimeType: string }>();
  for (const file of jobFiles) {
    if (!fileByJob.has(file.jobId)) fileByJob.set(file.jobId, file);
  }

  const split = { pdf: 0, office: 0, scan: 0 };
  for (const batch of batches) {
    const jobFile = batch.jobId ? fileByJob.get(batch.jobId) : undefined;
    split[importSourceOf(jobFile?.fileName ?? batch.fileName, jobFile?.mimeType)] += 1;
  }
  const recentBatches = batches.slice(0, 40);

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
            instituteBatchFilter,
            user.role === "teacher" ? eq(importBatches.createdBy, user.id) : undefined,
            gte(importBatches.createdAt, weekAgo),
            isNull(importBatches.removedAt),
          ),
        );
  const importsThisWeek = weekBatches.length;
  const listedBatches = recentBatches;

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
    recentImports: listedBatches.map((batch) => ({
      id: batch.id,
      fileName: (batch.jobId ? fileByJob.get(batch.jobId)?.fileName : undefined) ?? batch.fileName,
      rowCount: batch.rowCount,
      source: importSourceOf(
        (batch.jobId ? fileByJob.get(batch.jobId)?.fileName : undefined) ?? batch.fileName,
        batch.jobId ? fileByJob.get(batch.jobId)?.mimeType : undefined,
      ),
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
