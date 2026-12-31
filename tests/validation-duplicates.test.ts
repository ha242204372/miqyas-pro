import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { matchDuplicate, normalizeStem, validatePdfMcqRow } from "../src/lib/pdf-mcq";
import { validatePdfSubjectiveRow } from "../src/lib/pdf-subjective";

const validMcq = {
  stemEn: "The basic unit of life is:",
  stemUr: "",
  optionsEn: ["Tissue", "Organ", "Cell", "Organism"],
  optionsUr: ["", "", "", ""],
  correctOptionIndex: 2,
  difficulty: "medium",
  marks: 1,
  smartSyllabus: "ptb-alp-2026",
};

describe("validation and duplicate detection", () => {
  it("accepts EN-only MCQ rows", () => {
    assert.deepEqual(validatePdfMcqRow(validMcq), {});
  });

  it("accepts UR-only MCQ rows", () => {
    const errors = validatePdfMcqRow({
      ...validMcq,
      stemEn: "",
      stemUr: "زندگی کی بنیادی اکائی ہے:",
      optionsEn: ["", "", "", ""],
      optionsUr: ["بافت", "عضو", "خلیہ", "جاندار"],
    });
    assert.deepEqual(errors, {});
  });

  it("accepts bilingual MCQ rows", () => {
    const errors = validatePdfMcqRow({
      ...validMcq,
      stemUr: "زندگی کی بنیادی اکائی ہے:",
      optionsUr: ["بافت", "عضو", "خلیہ", "جاندار"],
    });
    assert.deepEqual(errors, {});
  });

  it("rejects partial Urdu options", () => {
    const errors = validatePdfMcqRow({
      ...validMcq,
      optionsUr: ["بافت", "عضو", "", ""],
    });
    assert.equal(Boolean(errors.optionsUr), true);
  });

  it("rejects duplicate options", () => {
    const errors = validatePdfMcqRow({
      ...validMcq,
      optionsEn: ["Cell", "Cell", "Organ", "Tissue"],
    });
    assert.equal(errors.optionsEn, "needs_human_review: English options must be unique within the MCQ.");
  });

  it("matches normalized stems for duplicates", () => {
    assert.equal(normalizeStem("  The   BASIC unit of life is: "), "the basic unit of life is:");
    const match = matchDuplicate(
      { stemEn: "The  basic unit of life is:", stemUr: "" },
      [{ id: "q1", chapterId: "c1", stemEn: "The basic unit of life is:", stemUr: null }],
      "c1",
    );
    assert.equal(match?.id, "q1");
  });

  it("accepts EN-only, UR-only, and bilingual subjective rows", () => {
    assert.deepEqual(
      validatePdfSubjectiveRow({
        stemEn: "Define photosynthesis.",
        stemUr: "",
        answerKeyEn: "",
        answerKeyUr: "",
        difficulty: "easy",
        marks: 2,
        smartSyllabus: "ptb-alp-2026",
      }),
      {},
    );
    assert.deepEqual(
      validatePdfSubjectiveRow({
        stemEn: "",
        stemUr: "ضیائی تالیف کی تعریف کریں۔",
        difficulty: "medium",
        marks: 2,
        smartSyllabus: "ptb-alp-2026",
      }),
      {},
    );
    assert.deepEqual(
      validatePdfSubjectiveRow({
        stemEn: "Define photosynthesis.",
        stemUr: "ضیائی تالیف کی تعریف کریں۔",
        answerKeyEn: "Plants make food.",
        answerKeyUr: "پودے خوراک بناتے ہیں۔",
        difficulty: "hard",
        marks: 5,
        smartSyllabus: "ptb-alp-2026",
      }),
      {},
    );
  });

  it("rejects zero-width characters on subjective rows", () => {
    const errors = validatePdfSubjectiveRow({
      stemEn: "Define\u200B photosynthesis.",
      stemUr: "",
      difficulty: "medium",
      marks: 2,
      smartSyllabus: "ptb-alp-2026",
    });
    assert.equal(Boolean(errors.row), true);
  });
});
