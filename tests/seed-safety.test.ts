import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { after, describe, it } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import {
  chapters,
  grades,
  importBatches,
  paperQuestions,
  papers,
  questions,
  subjects,
  users,
} from "../src/db/schema";
import { questionTypeId } from "../src/lib/catalog-refs";
import { seedDeleteBlockReason } from "../src/lib/seed-delete";
import { DB_SKIP } from "./db-skip";

const marker = "QA seed safety";

function runSeed() {
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn("npx", ["tsx", "src/db/seed.ts"], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      output += String(chunk);
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, output }));
  });
}

describe("seed delete ownership", () => {
  it("blocks imported, academy-owned, adnan-tagged, and non-seed rows", () => {
    assert.equal(seedDeleteBlockReason({ id: "1", importBatchId: "batch", boardTag: "PTB" }), "import_batch_id");
    assert.equal(seedDeleteBlockReason({ id: "1", instituteId: "academy", boardTag: "PTB" }), "institute_id");
    assert.equal(seedDeleteBlockReason({ id: "1", ownerScope: "institute", boardTag: "PTB" }), "owner_scope");
    assert.equal(
      seedDeleteBlockReason({ id: "1", boardTag: "PTB", syllabusTags: ["adnan-chemtech9-ch2-q5"] }),
      "adnan tag",
    );
    assert.equal(seedDeleteBlockReason({ id: "1", boardTag: "PDF-MCQ", syllabusTags: [] }), "non-seed source");
    assert.equal(seedDeleteBlockReason({ id: "1", boardTag: "PTB", syllabusTags: ["smart_syllabus_2027"] }), null);
  });

  it("keeps an imported question and a paper-referenced question when the seed runs", { skip: DB_SKIP, timeout: 600_000 }, async () => {
    const catalog = (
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
        .innerJoin(users, eq(users.email, "admin@miqyas.local"))
        .where(and(eq(grades.slug, "9"), eq(subjects.slug, "chemistry-tech"), eq(chapters.sortOrder, 2)))
        .limit(1)
    )[0];
    assert.ok(catalog, "Class 9 Chemistry-Tech chapter 2 must exist before the seed safety test");

    const typeId = await questionTypeId("mcq");
    const batch = (
      await db
        .insert(importBatches)
        .values({
          fileName: `${marker}.pdf`,
          subjectId: catalog.subjectId,
          chapterId: catalog.chapterId,
          kind: "pdf",
          rowCount: 1,
          createdBy: catalog.userId,
          instituteId: catalog.instituteId,
        })
        .returning()
    )[0];

    const imported = (
      await db
        .insert(questions)
        .values({
          chapterId: catalog.chapterId,
          curriculumId: catalog.curriculumId,
          questionTypeId: typeId,
          stemEn: `${marker} imported stem`,
          stemUr: `${marker} درآمد شدہ سوال`,
          boardTag: "PTB",
          syllabusTags: ["adnan-chemtech9", "adnan-chemtech9-ch2", "adnan-chemtech9-ch2-q5"],
          importBatchId: batch.id,
          ownerScope: "global",
        })
        .returning()
    )[0];

    const referenced = (
      await db
        .insert(questions)
        .values({
          chapterId: catalog.chapterId,
          curriculumId: catalog.curriculumId,
          questionTypeId: typeId,
          stemEn: `${marker} paper stem`,
          stemUr: `${marker} پرچہ سوال`,
          boardTag: "PTB",
          syllabusTags: ["adnan-chemtech9", "adnan-chemtech9-ch2", "adnan-chemtech9-ch2-q14"],
          ownerScope: "global",
        })
        .returning()
    )[0];

    const paper = (
      await db
        .insert(papers)
        .values({
          instituteId: catalog.instituteId,
          createdBy: catalog.userId,
          title: `${marker} paper`,
          curriculumId: catalog.curriculumId,
          subjectId: catalog.subjectId,
        })
        .returning()
    )[0];
    await db.insert(paperQuestions).values({ paperId: paper.id, questionId: referenced.id, sortOrder: 1 });

    const cleanup = async () => {
      await db.delete(paperQuestions).where(eq(paperQuestions.paperId, paper.id));
      await db.delete(papers).where(eq(papers.id, paper.id));
      await db.delete(questions).where(inArray(questions.id, [imported.id, referenced.id]));
      await db.delete(importBatches).where(eq(importBatches.id, batch.id));
    };

    try {
      const result = await runSeed();
      assert.equal(result.code, 0, result.output.slice(-2000));
      const survivors = await db
        .select({ id: questions.id })
        .from(questions)
        .where(inArray(questions.id, [imported.id, referenced.id]));
      assert.deepEqual(
        survivors.map((row) => row.id).sort(),
        [imported.id, referenced.id].sort(),
      );
      const teacher = (await db.select({ id: users.id }).from(users).where(eq(users.email, "teacher@miqyas.local")).limit(1))[0];
      const student = (await db.select({ id: users.id }).from(users).where(eq(users.email, "student1@miqyas.local")).limit(1))[0];
      assert.ok(teacher, "demo teacher must exist after seed");
      assert.ok(student, "demo student must exist after seed");
    } finally {
      await cleanup();
    }
  });
});

after(async () => {
  if (DB_SKIP) return;
  const leftovers = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, `${marker} imported stem`));
  if (leftovers.length) {
    await db.delete(questions).where(inArray(questions.id, leftovers.map((row) => row.id)));
  }
});
