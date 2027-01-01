import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, grades, importBatches, importDrafts, importJobs, questionAnswers, questions, subjects } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { recordInsertedBatch, undoImportBatch } from "@/lib/import-batch";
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
  if (input.viewer && job.instituteId !== input.viewer.instituteId && input.viewer.role !== "admin") {
    throw new Error("Import job not found.");
  }

  const existingBatch = (
    await db.select().from(importBatches).where(eq(importBatches.jobId, job.id)).limit(1)
  )[0];
  if (job.status === "saved" && existingBatch) {
    return { inserted: 0, skipped: 0, batchId: existingBatch.id, idempotent: true };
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
    for (const draft of drafts) {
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
            chapterId: job.chapterId,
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

    const batch = await recordInsertedBatch(tx, {
      fileName: `smart-import-${job.id}`,
      subjectId: job.subjectId,
      chapterId: job.chapterId,
      kind: "mcq",
      createdBy: input.userId,
      insertedIds,
    });
    if (batch) {
      await tx
        .update(importBatches)
        .set({ jobId: job.id, instituteId: job.instituteId, ownerScope: "private" })
        .where(eq(importBatches.id, batch.id));
    }
    await tx.update(importJobs).set({ status: "saved", updatedAt: new Date() }).where(eq(importJobs.id, job.id));
    return { inserted: insertedIds.length, skipped, batchId: batch?.id ?? null, idempotent: false };
  });

  return result;
}

export async function undoSmartImportBatch(batchId: string, userId: string) {
  return undoImportBatch(batchId, userId);
}

export async function listVisibleDuplicateIds(viewer: QuestionViewer, ids: string[]) {
  if (!ids.length) return [];
  return db
    .select({ id: questions.id })
    .from(questions)
    .where(and(inArray(questions.id, ids), visibleQuestionsFilter(viewer)));
}
