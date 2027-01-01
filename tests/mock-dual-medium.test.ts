import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { mockExamQuestions, mockExams, papers, questions } from "../src/db/schema";
import { englishCopy } from "../src/lib/english-copy";
import { isDualMedium } from "../src/lib/mock-medium";
import { DB_SKIP } from "./db-skip";

describe("dual-medium mock stems", { skip: DB_SKIP }, () => {
  it("keeps English and Urdu stems on PTB-PHY-9 and treats the paper as dual-medium", async () => {
    const exam = (await db.select().from(mockExams).where(eq(mockExams.accessCode, "PTB-PHY-9")).limit(1))[0];
    assert.ok(exam);
    assert.ok(exam.paperId);
    const paper = (await db.select().from(papers).where(eq(papers.id, exam.paperId)).limit(1))[0];
    assert.equal(paper?.medium, "dual_en_ur");
    assert.equal(isDualMedium(paper?.medium), true);

    const rows = await db
      .select({
        sortOrder: mockExamQuestions.sortOrder,
        stemEn: questions.stemEn,
        stemUr: questions.stemUr,
      })
      .from(mockExamQuestions)
      .innerJoin(questions, eq(mockExamQuestions.questionId, questions.id))
      .where(eq(mockExamQuestions.mockExamId, exam.id));
    rows.sort((a, b) => a.sortOrder - b.sortOrder);
    assert.ok(rows.length > 0);
    const first = rows[0];
    assert.ok(englishCopy(first.stemEn, first.stemUr));
    assert.ok((first.stemUr ?? "").trim());
    const missingEnglish = rows.filter((row) => !englishCopy(row.stemEn, row.stemUr));
    assert.equal(missingEnglish.length, 0);
  });
});
