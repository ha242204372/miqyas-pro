import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, importDrafts, importFiles, importJobs, importPages, subjects, users } from "@/db/schema";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";
import { extractImportFile } from "@/lib/smart-import/extract";
import { getObjectStore } from "@/lib/smart-import/object-store";
import { visibleQuestionsFilter, type QuestionViewer } from "@/lib/question-visibility";
import { questions } from "@/db/schema";

async function viewerForUser(userId: string): Promise<QuestionViewer> {
  const user = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0];
  if (!user) return null;
  return { id: user.id, role: user.role, instituteId: user.instituteId, branchIds: [] };
}

export async function claimNextImportJob(workerId: string) {
  const claimed = await db.execute(sql`
    UPDATE import_jobs
    SET status = 'running', locked_at = now(), locked_by = ${workerId}, updated_at = now()
    WHERE id = (
      SELECT id FROM import_jobs
      WHERE status = 'queued'
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id
  `);
  const row = claimed.rows[0] as { id?: string } | undefined;
  return row?.id ?? null;
}

export async function processImportJob(jobId: string) {
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, jobId)).limit(1))[0];
  if (!job) return;
  const subject = (await db.select().from(subjects).where(eq(subjects.id, job.subjectId)).limit(1))[0];
  const chapter = (await db.select().from(chapters).where(eq(chapters.id, job.chapterId)).limit(1))[0];
  if (!subject || !chapter) {
    await db.update(importJobs).set({ status: "failed", error: "Chapter mapping was lost.", finishedAt: new Date() }).where(eq(importJobs.id, jobId));
    return;
  }

  const viewer = await viewerForUser(job.createdBy);
  const existing = (await findSubjectDuplicates(job.subjectId, "mcq")).filter(Boolean);
  const visibleSubject = (
    await db
      .select({ id: questions.id })
      .from(questions)
      .where(visibleQuestionsFilter(viewer))
  ).map((row) => row.id);
  const visibleSet = new Set(visibleSubject);
  const scopedExisting = existing.filter((row) => visibleSet.has(row.id));

  const files = await db.select().from(importFiles).where(eq(importFiles.jobId, jobId));
  const store = getObjectStore();
  let failed = false;
  let jobError: string | null = null;

  for (const file of files) {
    try {
      const bytes = await store.get(file.storageKey);
      const extracted = await extractImportFile({
        bytes,
        fileName: file.fileName,
        mimeType: file.mimeType,
        subjectSlug: subject.slug,
        chapterId: job.chapterId,
        existing: scopedExisting,
        jobId,
        fileId: file.id,
      });
      await db.insert(importPages).values({
        fileId: file.id,
        pageNumber: 1,
        status: extracted.status,
        textChars: extracted.drafts.reduce((sum, draft) => sum + draft.stemEn.length, 0),
        classification: extracted.status,
        error: extracted.error,
      });
      for (const draft of extracted.drafts) {
        await db.insert(importDrafts).values({
          jobId,
          fileId: file.id,
          localId: `${file.id}-${draft.localId}`,
          questionNumber: draft.number,
          stemEn: draft.stemEn,
          optionsEn: draft.optionsEn,
          correctOptionIndex: draft.correctOptionIndex,
          bucket: draft.bucket,
          confidence: draft.confidence,
          reasons: draft.reasons,
          duplicateQuestionId: draft.duplicateQuestionId,
          reviewStatus: draft.reviewStatus,
          rejectReason: draft.rejectReason,
        });
      }
      await db
        .update(importFiles)
        .set({ status: extracted.status, error: extracted.error })
        .where(eq(importFiles.id, file.id));
      if (extracted.status === "failed" || extracted.status === "no_text_layer") {
        failed = extracted.status === "failed" ? true : failed;
        jobError = extracted.error;
      }
    } catch (err) {
      failed = true;
      jobError = err instanceof Error ? err.message : "The file could not be read.";
      await db.update(importFiles).set({ status: "failed", error: jobError }).where(eq(importFiles.id, file.id));
    }
  }

  await db
    .update(importJobs)
    .set({
      status: failed ? "failed" : "ready",
      error: failed ? jobError : jobError,
      finishedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(importJobs.id, jobId));
}

export async function runSmartImportWorkerOnce(workerId = "smart-import") {
  const jobId = await claimNextImportJob(workerId);
  if (!jobId) return null;
  await processImportJob(jobId);
  return jobId;
}
