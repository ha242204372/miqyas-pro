import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyReviewEdit, markReviewReady, readySaveRows } from "../src/lib/ingest/review";
import { evaluateQuestion } from "../src/lib/ingest/parse";
import { prepareMcqSave } from "../src/lib/pdf-mcq-save";
import type { IngestQuestion } from "../src/lib/ingest/types";
import { db } from "../src/db";
import { chapters, questions } from "../src/db/schema";
import { eq } from "drizzle-orm";
import { DB_SKIP } from "./db-skip";

function row(partial: Partial<IngestQuestion> & Pick<IngestQuestion, "localId" | "number" | "stemEn">): IngestQuestion {
  return {
    stemUr: partial.stemUr ?? partial.stemEn,
    optionsEn: partial.optionsEn ?? ["Positive", "Negative", "Zero", "Undefined"],
    optionsUr: partial.optionsUr ?? ["مثبت", "منفی", "صفر", "غیر واضح"],
    correctOptionIndex: partial.correctOptionIndex ?? 3,
    answer: partial.answer ?? "D",
    difficulty: "medium",
    marks: 1,
    page: partial.page ?? 1,
    bbox: partial.bbox ?? [8, 160, 580, 200],
    glyphs: partial.glyphs ?? {
      superscript: false,
      subscript: false,
      times: false,
      sqrt: false,
      logBase: true,
    },
    confidence: partial.confidence ?? 100,
    bucket: partial.bucket ?? "already_in_bank",
    reasons: partial.reasons ?? [],
    extractorReasons: partial.extractorReasons ?? [],
    duplicateMatch: partial.duplicateMatch ?? { id: `dup-${partial.number}`, stemEn: partial.stemEn, chapterId: "ch-2" },
    duplicateAction: partial.duplicateAction ?? "skip",
    cropUrl: partial.cropUrl ?? `/api/ingest/engine/crop?hash=abc&profile=maths&number=${partial.number}`,
    ...partial,
  };
}

describe("import review reducer", () => {
  it("changes only the edited row and keeps Already in bank plus the crop", () => {
    const rows = [
      row({ localId: "file-q-1", number: 1, stemEn: "Log(0) =. . . . . ." }),
      row({ localId: "file-q-2", number: 2, stemEn: "Log10, 000 =", correctOptionIndex: 2, answer: "C" }),
      row({
        localId: "file-q-45",
        number: 45,
        stemEn: "log (number) =",
        bucket: "needs_fix",
        reasons: ["Urdu options identical"],
        duplicateMatch: null,
        confidence: 75,
      }),
    ];
    const next = applyReviewEdit(rows, (item) => item.localId === "file-q-1", {
      correctOptionIndex: 0,
      answer: "A",
    });
    assert.equal(next[0]?.answer, "A");
    assert.equal(next[0]?.bucket, "already_in_bank");
    assert.equal(next[0]?.cropUrl, rows[0]?.cropUrl);
    assert.deepEqual(next[0]?.bbox, rows[0]?.bbox);
    assert.equal(next[0]?.page, 1);
    assert.equal(next[1]?.bucket, "already_in_bank");
    assert.equal(next[1]?.answer, "C");
    assert.equal(next[2]?.bucket, "needs_fix");
    assert.equal(next.filter((item) => item.bucket === "ready").length, 0);
    assert.equal(next.filter((item) => item.bucket === "already_in_bank").length, 2);
  });

  it("lets a corrected symbol-lost row become Ready and enter the save payload", () => {
    const source = row({
      localId: "chem-q-5",
      number: 5,
      stemEn: "",
      stemUr: "ایٹمی کمیت",
      optionsEn: ["", "", "", ""],
      optionsUr: ["amu 1.000", "amu 1.007", "amu 12", "amu 0.5"],
      correctOptionIndex: 1,
      answer: "B",
      bucket: "needs_fix",
      reasons: ["symbol lost"],
      extractorReasons: ["symbol lost"],
      duplicateMatch: null,
      confidence: 80,
      glyphs: { superscript: true, subscript: false, times: false, sqrt: false, logBase: false },
    });
    const edited = applyReviewEdit([source], () => true, {
      stemUr: "ایٹمی کمیت 1.007 amu ہے",
      optionsUr: ["1.000 amu", "1.007 amu", "12 amu", "0.5 amu"],
      correctOptionIndex: 1,
      answer: "B",
    });
    assert.equal(edited[0]?.extractorReasons.length, 0);
    assert.equal(edited[0]?.reasons.includes("symbol lost"), false);
    const marked = markReviewReady(edited[0]!);
    assert.equal(marked.blocked, null);
    assert.equal(marked.row.bucket, "ready");
    const payload = readySaveRows([marked.row]);
    assert.equal(payload.length, 1);
    assert.equal(payload[0]?.localId, "chem-q-5");
    assert.equal(payload[0]?.answer, "B");
  });

  it("never marks a lost log base Ready", () => {
    const checked = evaluateQuestion(
      {
        number: 1,
        stemEn: "log 3 = 1000",
        stemUr: "",
        optionsEn: ["log10 3 = 1000", "log3 10 = 1000", "log1000 3 = 10", "log3 1000 = 10"],
        optionsUr: ["", "", "", ""],
        answer: "A",
        glyphs: {
          superscript: false,
          subscript: false,
          times: false,
          sqrt: false,
          logBase: true,
          logBaseMissing: true,
        },
      },
      0,
    );
    assert.equal(checked.bucket, "needs_fix");
    assert.ok(checked.reasons.includes("Symbol lost: log base"));
    assert.ok(checked.confidence < 95);
  });
});

describe("save endpoint duplicate defense", { skip: DB_SKIP }, () => {
  it("skips rows that already exist unless update is flagged with the existing id", async () => {
    const sample = (
      await db
        .select({
          id: questions.id,
          chapterId: questions.chapterId,
          stemEn: questions.stemEn,
          stemUr: questions.stemUr,
          optionsEn: questions.optionsEn,
          optionsUr: questions.optionsUr,
          correctOptionIndex: questions.correctOptionIndex,
          subjectId: chapters.subjectId,
        })
        .from(questions)
        .innerJoin(chapters, eq(questions.chapterId, chapters.id))
        .limit(1)
    )[0];
    assert.ok(sample, "database needs at least one saved question");
    const payload = {
      stemEn: sample.stemEn,
      stemUr: sample.stemUr ?? "",
      optionsEn: sample.optionsEn ?? ["A", "B", "C", "D"],
      optionsUr: sample.optionsUr ?? ["", "", "", ""],
      correctOptionIndex: sample.correctOptionIndex,
      duplicateAction: "skip" as const,
      needsReview: false,
      reviewReasons: [],
    };
    const skipped = await prepareMcqSave(sample.subjectId, sample.chapterId, [payload]);
    assert.equal(skipped.prepared[0]?.skip, true);
    assert.equal(skipped.rowErrors.length, 0);

    const readyClaim = await prepareMcqSave(sample.subjectId, sample.chapterId, [
      { ...payload, duplicateAction: undefined },
    ]);
    assert.equal(readyClaim.prepared[0]?.skip, true);

    const update = await prepareMcqSave(sample.subjectId, sample.chapterId, [
      { ...payload, duplicateAction: "update" },
    ]);
    assert.equal(update.prepared[0]?.skip, false);
    assert.equal(update.prepared[0]?.duplicateMatch?.id, sample.id);
  });
});
