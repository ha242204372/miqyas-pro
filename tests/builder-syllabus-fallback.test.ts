import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../src/db";
import { chapters, questions, subjects } from "../src/db/schema";
import { loadAssemblePool } from "../src/lib/builder-assemble-pool";
import { DB_SKIP } from "./db-skip";

describe("builder syllabus fallback", { skip: DB_SKIP }, () => {
  it("keeps the tagged pool when the syllabus tag matches", async () => {
    const row = (
      await db
        .select({
          chapterId: chapters.id,
          subjectId: subjects.id,
        })
        .from(questions)
        .innerJoin(chapters, eq(questions.chapterId, chapters.id))
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .where(and(eq(questions.ownerScope, "global"), sql`'ptb-alp-2026' = ANY(${questions.syllabusTags})`))
        .limit(1)
    )[0];
    assert.ok(row);
    const result = await loadAssemblePool({
      subjectId: row.subjectId,
      chapterIds: [row.chapterId],
      syllabusTag: "ptb-alp-2026",
    });
    assert.equal(result.syllabusFallback, false);
    assert.equal(result.syllabusTag, "ptb-alp-2026");
    assert.ok(result.pool.length > 0);
    assert.ok(result.pool.every((question) => (question.syllabusTags ?? []).includes("ptb-alp-2026")));
  });

  it("falls back to the full chapter pool when the syllabus tag matches nothing", async () => {
    const row = (
      await db
        .select({
          chapterId: chapters.id,
          subjectId: subjects.id,
        })
        .from(questions)
        .innerJoin(chapters, eq(questions.chapterId, chapters.id))
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .where(eq(questions.ownerScope, "global"))
        .limit(1)
    )[0];
    assert.ok(row);
    const result = await loadAssemblePool({
      subjectId: row.subjectId,
      chapterIds: [row.chapterId],
      syllabusTag: "syllabus-tag-that-matches-nothing",
    });
    assert.equal(result.syllabusFallback, true);
    assert.equal(result.syllabusTag, "syllabus-tag-that-matches-nothing");
    assert.ok(result.pool.length > 0);
  });
});
