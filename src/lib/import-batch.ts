import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  importBatches,
  mockAnswers,
  mockAttempts,
  mockExamQuestions,
  paperQuestions,
  questionAnswers,
  questions,
  subjects,
  users,
  aiQuestionDrafts,
} from "@/db/schema";

export type ImportKind = "mcq" | "short" | "long";

export { canImportQuestions, IMPORT_ROLES } from "@/lib/import-roles";

export class ImportBatchError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function createImportBatch(
  tx: Tx,
  input: {
    fileName: string;
    subjectId: string;
    chapterId: string;
    kind: ImportKind;
    createdBy: string;
  },
) {
  const created = (
    await tx
      .insert(importBatches)
      .values({
        fileName: input.fileName,
        subjectId: input.subjectId,
        chapterId: input.chapterId,
        kind: input.kind,
        rowCount: 0,
        createdBy: input.createdBy,
      })
      .returning()
  )[0];
  if (!created) throw new ImportBatchError("The import batch could not be created.");
  return created;
}

export async function finishImportBatch(tx: Tx, batchId: string, rowCount: number) {
  await tx.update(importBatches).set({ rowCount }).where(eq(importBatches.id, batchId));
}

export async function recordInsertedBatch(
  tx: Tx,
  input: {
    fileName: string;
    subjectId: string;
    chapterId: string;
    kind: ImportKind;
    createdBy: string;
    insertedIds: string[];
  },
) {
  if (!input.insertedIds.length) return null;
  const batch = await createImportBatch(tx, input);
  await tx.update(questions).set({ importBatchId: batch.id }).where(inArray(questions.id, input.insertedIds));
  await finishImportBatch(tx, batch.id, input.insertedIds.length);
  return batch;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export async function batchRemovalBlock(batchId: string, tx: Tx | typeof db = db) {
  const rows = await tx
    .select({ id: questions.id })
    .from(questions)
    .where(eq(questions.importBatchId, batchId));
  const ids = rows.map((row) => row.id);
  if (!ids.length) return null;

  const mockExamRows = await tx
    .select({ mockExamId: mockExamQuestions.mockExamId })
    .from(mockExamQuestions)
    .where(inArray(mockExamQuestions.questionId, ids));
  const mockExamCount = new Set(mockExamRows.map((row) => row.mockExamId)).size;
  if (mockExamCount) {
    return `Used in ${plural(mockExamCount, "mock exam", "mock exams")}, so it can't be removed.`;
  }

  const mockAnswerRows = await tx
    .select({ mockExamId: mockAttempts.mockExamId })
    .from(mockAnswers)
    .innerJoin(mockAttempts, eq(mockAnswers.attemptId, mockAttempts.id))
    .where(inArray(mockAnswers.questionId, ids));
  const answeredExamCount = new Set(mockAnswerRows.map((row) => row.mockExamId)).size;
  if (answeredExamCount) {
    return `Used in ${plural(answeredExamCount, "mock exam", "mock exams")}, so it can't be removed.`;
  }

  const paperRows = await tx
    .select({ paperId: paperQuestions.paperId })
    .from(paperQuestions)
    .where(inArray(paperQuestions.questionId, ids));
  const paperCount = new Set(paperRows.map((row) => row.paperId)).size;
  if (paperCount) {
    return `Used in ${plural(paperCount, "paper", "papers")}, so it can't be removed.`;
  }

  const draftRows = await tx
    .select({ id: aiQuestionDrafts.id })
    .from(aiQuestionDrafts)
    .where(inArray(aiQuestionDrafts.duplicateOfQuestionId, ids));
  if (draftRows.length) {
    return "Used by other bank drafts, so it can't be removed.";
  }

  return null;
}

export async function listImportBatches(limit = 40) {
  const rows = await db
    .select({
      id: importBatches.id,
      fileName: importBatches.fileName,
      kind: importBatches.kind,
      rowCount: importBatches.rowCount,
      createdAt: importBatches.createdAt,
      removedAt: importBatches.removedAt,
      subjectName: subjects.nameEn,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
      createdByName: users.fullName,
    })
    .from(importBatches)
    .innerJoin(subjects, eq(importBatches.subjectId, subjects.id))
    .innerJoin(chapters, eq(importBatches.chapterId, chapters.id))
    .innerJoin(users, eq(importBatches.createdBy, users.id))
    .orderBy(desc(importBatches.createdAt))
    .limit(limit);

  return Promise.all(
    rows.map(async (row) => {
      const blockedReason = row.removedAt ? null : await batchRemovalBlock(row.id);
      return {
        ...row,
        createdAt: row.createdAt.toISOString(),
        removedAt: row.removedAt ? row.removedAt.toISOString() : null,
        status: row.removedAt ? "Removed" : blockedReason ? "Blocked" : "Saved",
        blockedReason,
      };
    }),
  );
}

export async function undoImportBatch(batchId: string, userId: string) {
  return db.transaction(async (tx) => {
    const batch = (await tx.select().from(importBatches).where(eq(importBatches.id, batchId)).limit(1))[0];
    if (!batch) throw new ImportBatchError("That import batch was not found.", 404);
    if (batch.removedAt) {
      return { removed: 0, alreadyRemoved: true, batchId };
    }
    const blocked = await batchRemovalBlock(batchId, tx);
    if (blocked) throw new ImportBatchError(blocked, 409);

    const saved = await tx
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.importBatchId, batchId));
    const ids = saved.map((row) => row.id);
    if (ids.length) {
      await tx.delete(questionAnswers).where(inArray(questionAnswers.questionId, ids));
      await tx.delete(questions).where(and(inArray(questions.id, ids), eq(questions.importBatchId, batchId)));
    }
    await tx
      .update(importBatches)
      .set({ removedAt: new Date(), removedBy: userId })
      .where(and(eq(importBatches.id, batchId), isNull(importBatches.removedAt)));
    return { removed: ids.length, alreadyRemoved: false, batchId };
  });
}
