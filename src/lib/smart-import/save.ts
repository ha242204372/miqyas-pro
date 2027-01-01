import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, grades, importBatches, importDrafts, importJobs, questionAnswers, questions, subjects } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { createImportBatch, finishImportBatch, recordInsertedBatch, undoImportBatch } from "@/lib/import-batch";
import { stemHash } from "@/lib/smart-import/stem-hash";
import { visibleQuestionsFilter, type QuestionViewer } from "@/lib/question-visibility";

const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export async function saveApprovedDrafts(input: {
  jobId: string;
  viewer: QuestionViewer;
  userId: string;
}) {
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, input.jobId)).limit(1))[0];
  if (!job) throw new Error("Import job not found.");
  if (input.viewer && job.instituteId !== input.viewer.instituteId) {
    throw new Error("Import job not found.");
  }

  const existingBatch = (
    await db.select().from(importBatches).where(eq(importBatches.jobId, job.id)).limit(1)
  )[0];
  if (job.status === "saved" && existingBatch) {
    return { inserted: 0, updated: existingBatch.updatedCount, skipped: 0, batchId: existingBatch.id, idempotent: true };
  }

  const drafts = await db
    .select()
    .from(importDrafts)
    .where(and(eq(importDrafts.jobId, job.id), eq(importDrafts.reviewStatus, "approved")));

  const typeId = await questionTypeId("mcq");
  const curriculum = (
    await db
      .select({ curriculumId: grades.curriculumId })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .where(eq(chapters.id, job.chapterId))
      .limit(1)
  )[0];
  if (!curriculum) throw new Error("Chapter mapping was lost.");

  const result = await db.transaction(async (tx) => {
    const insertedIds: string[] = [];
    let skipped = 0;
    let updated = 0;
    for (const draft of drafts) {
      const chapterId = draft.chapterId ?? job.chapterId;
      if (draft.duplicateQuestionId && draft.duplicateAction === "update") {
        const visible = (
          await tx
            .select({ id: questions.id })
            .from(questions)
            .where(and(eq(questions.id, draft.duplicateQuestionId), visibleQuestionsFilter(input.viewer)))
            .limit(1)
        )[0];
        if (!visible) {
          skipped += 1;
          continue;
        }
        const hash = stemHash(draft.stemEn);
        await tx
          .update(questions)
          .set({
            chapterId,
            stemEn: draft.stemEn,
            optionsEn: draft.optionsEn,
            correctOptionIndex: draft.correctOptionIndex,
            normalizedStemHash: hash,
            updatedAt: new Date(),
          })
          .where(eq(questions.id, visible.id));
        const index = draft.correctOptionIndex ?? 0;
        await tx
          .update(questionAnswers)
          .set({
            correctOptionIndex: index,
            correctOptionLetter: OPTION_LETTERS[index] ?? "A",
            answerKeyEn: draft.optionsEn[index] ?? "",
          })
          .where(eq(questionAnswers.questionId, visible.id));
        updated += 1;
        continue;
      }
      if (draft.bucket === "already_in_bank" || draft.duplicateQuestionId) {
        skipped += 1;
        continue;
      }
      const hash = stemHash(draft.stemEn);
      const clash = (
        await tx
          .select({ id: questions.id })
          .from(questions)
          .where(and(eq(questions.normalizedStemHash, hash), visibleQuestionsFilter(input.viewer)))
          .limit(1)
      )[0];
      if (clash) {
        skipped += 1;
        continue;
      }
      const created = (
        await tx
          .insert(questions)
          .values({
            chapterId,
            curriculumId: curriculum.curriculumId,
            questionTypeId: typeId,
            stemEn: draft.stemEn,
            optionsEn: draft.optionsEn,
            correctOptionIndex: draft.correctOptionIndex,
            ownerScope: "private",
            instituteId: job.instituteId,
            sourceBranchId: job.branchId,
            branchShareMode: job.branchId ? "branch" : "institute",
            normalizedStemHash: hash,
            stemHashCanonical: true,
            isCustom: true,
            boardTag: "SMART-IMPORT",
          })
          .returning()
      )[0];
      if (!created) throw new Error("The question could not be saved.");
      const index = draft.correctOptionIndex ?? 0;
      await tx.insert(questionAnswers).values({
        questionId: created.id,
        correctOptionIndex: index,
        correctOptionLetter: OPTION_LETTERS[index] ?? "A",
        answerKeyEn: draft.optionsEn[index] ?? "",
      });
      insertedIds.push(created.id);
    }

    let batchId: string | null = null;
    if (insertedIds.length) {
      const batch = await recordInsertedBatch(tx, {
        fileName: `smart-import-${job.id}`,
        subjectId: job.subjectId,
        chapterId: job.chapterId,
        kind: "mcq",
        createdBy: input.userId,
        insertedIds,
      });
      batchId = batch?.id ?? null;
    } else if (updated > 0) {
      const batch = await createImportBatch(tx, {
        fileName: `smart-import-${job.id}`,
        subjectId: job.subjectId,
        chapterId: job.chapterId,
        kind: "mcq",
        createdBy: input.userId,
      });
      await finishImportBatch(tx, batch.id, 0);
      batchId = batch.id;
    }
    if (batchId) {
      await tx
        .update(importBatches)
        .set({ jobId: job.id, instituteId: job.instituteId, ownerScope: "private", updatedCount: updated })
        .where(eq(importBatches.id, batchId));
    }
    await tx.update(importJobs).set({ status: "saved", updatedAt: new Date() }).where(eq(importJobs.id, job.id));
    return { inserted: insertedIds.length, updated, skipped, batchId, idempotent: false };
  });

  return result;
}

export async function undoSmartImportBatch(batchId: string, userId: string) {
  return undoImportBatch(batchId, userId);
}
