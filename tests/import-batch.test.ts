import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "../src/db";
import {
  chapters,
  curricula,
  grades,
  importBatches,
  mockExamQuestions,
  mockExams,
  questionAnswers,
  questions,
  subjects,
  users,
} from "../src/db/schema";
import { questionTypeId } from "../src/lib/catalog-refs";
import {
  batchRemovalBlock,
  createImportBatch,
  finishImportBatch,
  ImportBatchError,
  recordInsertedBatch,
  undoImportBatch,
} from "../src/lib/import-batch";
import { prepareMcqSave, writeMcqRows } from "../src/lib/pdf-mcq-save";
import { DB_SKIP } from "./db-skip";

const marker = "QA import batch undo";

async function catalog() {
  const row = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        curriculumId: grades.curriculumId,
        userId: users.id,
        instituteId: users.instituteId,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(users, eq(users.role, "admin"))
      .limit(1)
  )[0];
  assert.ok(row);
  return row;
}

async function cleanup() {
  const saved = await db
    .select({ id: questions.id, batchId: questions.importBatchId })
    .from(questions)
    .where(like(questions.stemEn, `${marker}%`));
  const ids = saved.map((row) => row.id);
  const batchIds = [...new Set(saved.map((row) => row.batchId).filter((id): id is string => Boolean(id)))];
  if (ids.length) {
    await db.delete(mockExamQuestions).where(inArray(mockExamQuestions.questionId, ids));
    await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, ids));
    await db.delete(questions).where(inArray(questions.id, ids));
  }
  const leftover = await db.select({ id: importBatches.id }).from(importBatches).where(like(importBatches.fileName, `${marker}%`));
  const leftoverIds = [...new Set([...batchIds, ...leftover.map((row) => row.id)])];
  if (leftoverIds.length) await db.delete(importBatches).where(inArray(importBatches.id, leftoverIds));
  await db.delete(mockExams).where(like(mockExams.title, `${marker}%`));
}

async function saveBatch(ids: Awaited<ReturnType<typeof catalog>>, stems: string[]) {
  return db.transaction(async (tx) => {
    const batch = await createImportBatch(tx, {
      fileName: `${marker}.pdf`,
      subjectId: ids.subjectId,
      chapterId: ids.chapterId,
      kind: "mcq",
      createdBy: ids.userId,
    });
    const { prepared, rowErrors } = await prepareMcqSave(
      ids.subjectId,
      ids.chapterId,
      stems.map((stem, index) => ({
        localId: `q-${index + 1}`,
        number: index + 1,
        stemEn: stem,
        stemUr: "",
        optionsEn: ["alpha", "beta", "gamma", "delta"],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: 0,
        smartSyllabus: "ptb-alp-2026",
      })),
    );
    assert.equal(rowErrors.length, 0, JSON.stringify(rowErrors));
    const counts = await writeMcqRows(tx, {
      curriculumId: ids.curriculumId,
      chapterId: ids.chapterId,
      prepared,
      importBatchId: batch.id,
    });
    await finishImportBatch(tx, batch.id, counts.inserted);
    return { batch, counts };
  });
}

describe("import batch undo", { skip: DB_SKIP }, () => {
  after(async () => {
    if (DB_SKIP) return;
    await cleanup();
  });

  it("creates a batch, undoes only inserted rows, and treats a second undo as a no-op", async () => {
    await cleanup();
    const ids = await catalog();
    const keeperStem = `${marker} keeper`;
    const typeId = await questionTypeId("mcq");
    const keeper = (
      await db
        .insert(questions)
        .values({
          chapterId: ids.chapterId,
          curriculumId: ids.curriculumId,
          questionTypeId: typeId,
          stemEn: keeperStem,
          optionsEn: ["alpha", "beta", "gamma", "delta"],
          correctOptionIndex: 1,
          syllabusTags: ["ptb-alp-2026"],
        })
        .returning()
    )[0];
    await db.insert(questionAnswers).values({
      questionId: keeper.id,
      correctOptionIndex: 1,
      correctOptionLetter: "B",
      answerKeyEn: "beta",
    });

    const { batch, counts } = await saveBatch(ids, [`${marker} one`, `${marker} two`]);
    assert.equal(counts.inserted, 2);
    const linked = await db.select({ id: questions.id }).from(questions).where(eq(questions.importBatchId, batch.id));
    assert.equal(linked.length, 2);

    const first = await undoImportBatch(batch.id, ids.userId);
    assert.equal(first.removed, 2);
    assert.equal(first.alreadyRemoved, false);
    assert.equal((await db.select({ id: questions.id }).from(questions).where(eq(questions.importBatchId, batch.id))).length, 0);
    assert.equal((await db.select({ id: questions.id }).from(questions).where(eq(questions.id, keeper.id))).length, 1);
    const removed = (await db.select().from(importBatches).where(eq(importBatches.id, batch.id)))[0];
    assert.ok(removed?.removedAt);

    const second = await undoImportBatch(batch.id, ids.userId);
    assert.equal(second.removed, 0);
    assert.equal(second.alreadyRemoved, true);
    assert.equal((await db.select({ id: questions.id }).from(questions).where(eq(questions.id, keeper.id))).length, 1);
  });

  it("sets questions.updated_at when an existing row is updated", async () => {
    await cleanup();
    const ids = await catalog();
    const { batch } = await saveBatch(ids, [`${marker} update stamp`]);
    const question = (await db.select().from(questions).where(eq(questions.importBatchId, batch.id)))[0];
    assert.ok(question);
    const before = question.updatedAt;
    await new Promise((resolve) => setTimeout(resolve, 20));
    const { prepared } = await prepareMcqSave(ids.subjectId, ids.chapterId, [
      {
        localId: "q-1",
        stemEn: `${marker} update stamp`,
        stemUr: "",
        optionsEn: ["alpha", "beta", "gamma", "delta"],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: 1,
        smartSyllabus: "ptb-alp-2026",
        duplicateAction: "update",
      },
    ]);
    await db.transaction(async (tx) => {
      await writeMcqRows(tx, {
        curriculumId: ids.curriculumId,
        chapterId: ids.chapterId,
        prepared,
      });
    });
    const after = (await db.select().from(questions).where(eq(questions.id, question.id)))[0];
    assert.ok(after?.updatedAt);
    assert.ok(after.updatedAt.getTime() >= before.getTime());
    assert.equal(after.correctOptionIndex, 1);
  });

  it("does not create a batch when every row is a skipped duplicate", async () => {
    await cleanup();
    const ids = await catalog();
    const stem = `${marker} skip only`;
    const first = await saveBatch(ids, [stem]);
    assert.equal(first.counts.inserted, 1);
    const before = (await db.select({ id: importBatches.id }).from(importBatches).where(like(importBatches.fileName, `${marker}%`))).length;
    const second = await db.transaction(async (tx) => {
      const { prepared } = await prepareMcqSave(ids.subjectId, ids.chapterId, [
        {
          localId: "q-1",
          stemEn: stem,
          stemUr: "",
          optionsEn: ["alpha", "beta", "gamma", "delta"],
          optionsUr: ["", "", "", ""],
          correctOptionIndex: 0,
          smartSyllabus: "ptb-alp-2026",
        },
      ]);
      const counts = await writeMcqRows(tx, {
        curriculumId: ids.curriculumId,
        chapterId: ids.chapterId,
        prepared,
      });
      const batch = await recordInsertedBatch(tx, {
        fileName: `${marker}-skip.pdf`,
        subjectId: ids.subjectId,
        chapterId: ids.chapterId,
        kind: "mcq",
        createdBy: ids.userId,
        insertedIds: counts.insertedIds,
      });
      return { counts, batch };
    });
    assert.equal(second.counts.inserted, 0);
    assert.equal(second.counts.skipped, 1);
    assert.equal(second.batch, null);
    const after = (await db.select({ id: importBatches.id }).from(importBatches).where(like(importBatches.fileName, `${marker}%`))).length;
    assert.equal(after, before);
  });

  it("blocks undo when a batch question is used in a mock exam", async () => {
    await cleanup();
    const ids = await catalog();
    const { batch } = await saveBatch(ids, [`${marker} mock`]);
    const question = (await db.select().from(questions).where(eq(questions.importBatchId, batch.id)))[0];
    assert.ok(question);
    const curriculum = (await db.select({ id: curricula.id }).from(curricula).where(eq(curricula.id, ids.curriculumId)).limit(1))[0];
    assert.ok(curriculum);
    const exam = (
      await db
        .insert(mockExams)
        .values({
          instituteId: ids.instituteId,
          title: `${marker} exam`,
          curriculumId: ids.curriculumId,
          accessCode: `QA${Date.now()}`,
        })
        .returning()
    )[0];
    await db.insert(mockExamQuestions).values({ mockExamId: exam.id, questionId: question.id, sortOrder: 1, marks: 1 });
    assert.equal(await batchRemovalBlock(batch.id), "Used in 1 mock exam, so it can't be removed.");
    await assert.rejects(() => undoImportBatch(batch.id, ids.userId), (err: unknown) => {
      assert.ok(err instanceof ImportBatchError);
      assert.equal(err.message, "Used in 1 mock exam, so it can't be removed.");
      return true;
    });
    assert.equal((await db.select({ id: questions.id }).from(questions).where(eq(questions.id, question.id))).length, 1);
    await db.delete(mockExamQuestions).where(eq(mockExamQuestions.mockExamId, exam.id));
    await db.delete(mockExams).where(eq(mockExams.id, exam.id));
  });
});
