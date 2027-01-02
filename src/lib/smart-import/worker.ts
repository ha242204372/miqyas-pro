import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { chapters, importDrafts, importFiles, importJobs, importPages, subjects, users } from "@/db/schema";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";
import { extractImportFile } from "@/lib/smart-import/extract";
import { getObjectStore } from "@/lib/smart-import/object-store";
import { locateQuestionBBox, pageImageKey, rasterizePdfPages } from "@/lib/smart-import/raster";
import { isPdfReaderMissingError, PDF_READER_MISSING_MESSAGE } from "@/lib/pdf-reader";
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

export async function claimImportJob(jobId: string, workerId: string) {
  const claimed = await db.execute(sql`
    UPDATE import_jobs
    SET status = 'running', locked_at = now(), locked_by = ${workerId}, updated_at = now()
    WHERE id = ${jobId} AND status = 'queued'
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
      await db.update(importFiles).set({ status: "reading", error: null }).where(eq(importFiles.id, file.id));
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
      const isPdf = file.fileName.toLowerCase().endsWith(".pdf") || file.mimeType.toLowerCase().includes("pdf");
      const isImage = file.mimeType.toLowerCase().startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.fileName);
      let rasterPages: ReturnType<typeof rasterizePdfPages> = [];
      if (isPdf && (extracted.status === "ready" || extracted.status === "no_text_layer")) {
        try {
          rasterPages = rasterizePdfPages(bytes);
        } catch {
          rasterPages = [];
        }
      }
      const rasterByPage = new Map(rasterPages.map((page) => [page.pageNumber, page]));
      const pageIds = new Map<number, string>();
      const pagesToStore = rasterPages.length
        ? rasterPages.map((page) => ({
            pageNumber: page.pageNumber,
            status: extracted.pages.find((item) => item.pageNumber === page.pageNumber)?.status ?? extracted.status,
            textChars: extracted.pages.find((item) => item.pageNumber === page.pageNumber)?.textChars ?? 0,
            classification: extracted.pages.find((item) => item.pageNumber === page.pageNumber)?.classification ?? extracted.status,
            error: extracted.pages.find((item) => item.pageNumber === page.pageNumber)?.error ?? null,
            pageText: extracted.pages.find((item) => item.pageNumber === page.pageNumber)?.pageText ?? "",
            pageWidth: page.width,
            pageHeight: page.height,
            png: page.png,
          }))
        : extracted.pages.map((page) => ({
            ...page,
            pageWidth: null as number | null,
            pageHeight: null as number | null,
            png: isImage && page.pageNumber === 1 ? bytes : (null as Buffer | null),
          }));
      for (const page of pagesToStore) {
        let imageStorageKey: string | null = null;
        if (page.png) {
          imageStorageKey = pageImageKey(jobId, file.id, page.pageNumber);
          await store.put(imageStorageKey, page.png);
        }
        const inserted = (
          await db
            .insert(importPages)
            .values({
              fileId: file.id,
              pageNumber: page.pageNumber,
              status: page.status,
              textChars: page.textChars,
              classification: page.classification,
              error: page.error,
              pageText: page.pageText,
              imageStorageKey,
              pageWidth: page.pageWidth,
              pageHeight: page.pageHeight,
            })
            .returning()
        )[0];
        if (inserted) pageIds.set(page.pageNumber, inserted.id);
      }
      for (const draft of extracted.drafts) {
        const pageNumber = typeof draft.source.page === "number" ? draft.source.page : 1;
        const raster = rasterByPage.get(pageNumber) ?? rasterByPage.get(1);
        const bboxNorm = draft.source.bboxNorm;
        const bbox = bboxNorm && raster
          ? [bboxNorm[0] * raster.width, bboxNorm[1] * raster.height, bboxNorm[2] * raster.width, bboxNorm[3] * raster.height] as [number, number, number, number]
          : raster
            ? locateQuestionBBox(draft.stemEn, draft.optionsEn, raster.words, raster.width, raster.height)
            : null;
        await db.insert(importDrafts).values({
          jobId,
          fileId: file.id,
          pageId: pageIds.get(pageNumber) ?? pageIds.get(1) ?? null,
          localId: `${file.id}-${draft.localId}`,
          questionNumber: draft.number,
          stemEn: draft.stemEn,
          optionsEn: draft.optionsEn,
          correctOptionIndex: draft.correctOptionIndex,
          bucket: draft.bucket,
          confidence: Math.max(0, Math.min(100, Math.round(draft.confidence))),
          reasons: draft.reasons,
          duplicateQuestionId: draft.duplicateQuestionId,
          duplicateAction: "skip",
          chapterId: job.chapterId,
          source: { ...draft.source, bbox, pageWidth: raster?.width ?? null, pageHeight: raster?.height ?? null },
          reviewStatus: draft.reviewStatus,
          rejectReason: draft.rejectReason,
        });
      }
      await db
        .update(importFiles)
        .set({
          status: extracted.status,
          error: extracted.error,
          extractedText: extracted.extractedText,
          sheetJson: extracted.sheet,
          pageCount: extracted.pageCount,
        })
        .where(eq(importFiles.id, file.id));
      if (extracted.status === "failed" || extracted.status === "no_text_layer") {
        failed = extracted.status === "failed" ? true : failed;
        jobError = extracted.error;
      }
    } catch (err) {
      failed = true;
      if (isPdfReaderMissingError(err)) {
        console.error("[smart-import] missing dependency: pymupdf");
        jobError = PDF_READER_MISSING_MESSAGE;
      } else {
        jobError = "The file could not be read. Upload a valid PDF, Word, Excel, or CSV file.";
        console.error("[smart-import]", err instanceof Error ? err.message : err);
      }
      await db.update(importFiles).set({ status: "failed", error: jobError }).where(eq(importFiles.id, file.id));
    }
  }

  const drafts = await db.select({ id: importDrafts.id }).from(importDrafts).where(eq(importDrafts.jobId, jobId));
  const onlyUnreadable = !failed && drafts.length === 0 && files.length > 0;
  await db
    .update(importJobs)
    .set({
      status: failed ? "failed" : onlyUnreadable ? "no_text_layer" : "ready",
      error: jobError,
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

export async function runSmartImportJob(jobId: string, workerId = "smart-import") {
  const claimed = await claimImportJob(jobId, workerId);
  if (!claimed) return null;
  await processImportJob(claimed);
  return claimed;
}
