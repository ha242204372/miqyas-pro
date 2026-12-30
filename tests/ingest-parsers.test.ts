import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import { matchChapter } from "../src/lib/chapter-match";
import {
  embedMiqyasPdfPayload,
  readMiqyasPdfPayload,
  rowsFromMiqyasPaperPayload,
  type MiqyasPaperPayload,
} from "../src/lib/miqyas-pdf-payload";
import { extractPdfMcqText } from "../src/lib/pdf-mcq-extract";
import { cleanPdfText, parseMcqLines, parseMcqText, type PdfExtractLine } from "../src/lib/pdf-mcq";
import { parseSubjectiveText } from "../src/lib/pdf-subjective";

function line(text: string, y = 0, spans: PdfExtractLine["spans"] = []): PdfExtractLine {
  return { text, y, spans };
}

describe("MCQ parser", () => {
  it("parses horizontal 4-column options", () => {
    const rows = parseMcqLines([
      line("1. The basic unit of life is:"),
      line("(A) Tissue (B) Organ (C) Cell (D) Organism", 20, [
        { text: "(A)", x: 40, y: 20 },
        { text: "Tissue", x: 70, y: 20 },
        { text: "(B)", x: 160, y: 20 },
        { text: "Organ", x: 190, y: 20 },
        { text: "(C)", x: 280, y: 20 },
        { text: "Cell", x: 310, y: 20 },
        { text: "(D)", x: 400, y: 20 },
        { text: "Organism", x: 430, y: 20 },
      ]),
      line("Answer: C"),
    ]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.stemEn, "The basic unit of life is:");
    assert.deepEqual(rows[0]?.optionsEn, ["Tissue", "Organ", "Cell", "Organism"]);
    assert.equal(rows[0]?.correctOptionIndex, 2);
    assert.equal(rows[0]?.needsReview, false);
  });

  it("keeps wrapped 2-line options in their columns", () => {
    const rows = parseMcqLines([
      line("1. Choose the correct sequence:"),
      line("(A) Observations (B) Hypothesis (C) Law (D) Theory", 20, [
        { text: "(A)", x: 40, y: 20 },
        { text: "Observations", x: 70, y: 20 },
        { text: "(B)", x: 180, y: 20 },
        { text: "Hypothesis", x: 210, y: 20 },
        { text: "(C)", x: 310, y: 20 },
        { text: "Law", x: 340, y: 20 },
        { text: "(D)", x: 400, y: 20 },
        { text: "Theory", x: 430, y: 20 },
      ]),
      line("then hypothesis then deduction", 32, [
        { text: "then", x: 70, y: 32 },
        { text: "hypothesis", x: 100, y: 32 },
        { text: "then", x: 210, y: 32 },
        { text: "deduction", x: 240, y: 32 },
      ]),
      line("Answer: A"),
    ]);
    assert.equal(rows.length, 1);
    assert.match(rows[0]?.optionsEn[0] ?? "", /Observations then hypothesis/);
    assert.match(rows[0]?.optionsEn[1] ?? "", /Hypothesis then deduction/);
    assert.equal(rows[0]?.optionsEn[2], "Law");
    assert.equal(rows[0]?.optionsEn[3], "Theory");
  });

  it("skips OMR sheet garbage rows", () => {
    const rows = parseMcqText(`1. Define a cell.
(A) Tissue
(B) Organ
(C) Cell
(D) Organism
Answer: C
OMR Answer Sheet
1 A B C D
2 A B C D
Shade the correct circle`);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.stemEn.includes("OMR"), false);
    assert.equal(rows[0]?.correctOptionIndex, 2);
  });

  it("strips zero-width and null bytes", () => {
    const dirty = "The\u200B cell\uFEFF is\u0000 alive";
    assert.equal(cleanPdfText(dirty), "The cell is alive");
    const rows = parseMcqText(`1. The\u200B cell\u0000 is:
(A) Tissue
(B) Organ
(C) Cell
(D) Organism
Answer: C`);
    assert.equal(rows[0]?.stemEn.includes("\u200B"), false);
    assert.equal(rows[0]?.stemEn.includes("\u0000"), false);
  });
});

describe("Short and Long subjective parser", () => {
  it("parses numbered short questions with optional answers", () => {
    const rows = parseSubjectiveText(
      `Short Questions
1. Define photosynthesis.
Answer: Photosynthesis is the process plants use to make food.
2. What is a tissue?
`,
      "short",
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.stemEn, "Define photosynthesis.");
    assert.equal(rows[0]?.answerKeyEn, "Photosynthesis is the process plants use to make food.");
    assert.equal(rows[0]?.marks, 2);
    assert.equal(rows[1]?.stemEn, "What is a tissue?");
    assert.equal(rows[1]?.answerKeyEn, "");
  });

  it("parses bilingual long questions and flags skipped numbering", () => {
    const rows = parseSubjectiveText(
      `1. Explain the structure of a cell.
خلیے کی ساخت بیان کریں۔
3. Describe mitosis in detail.
`,
      "long",
    );
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.stemEn, "Explain the structure of a cell.");
    assert.equal(rows[0]?.stemUr, "خلیے کی ساخت بیان کریں۔");
    assert.equal(rows[0]?.marks, 5);
    assert.equal(rows[1]?.needsReview, true);
    assert.equal(rows[1]?.reviewReasons.some((reason) => /numbering skipped/i.test(reason)), true);
  });
});

describe("miqyas-embedded payload", () => {
  it("round-trips a paper payload without leaking answer keys", async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const blank = await pdf.save();
    const payload: MiqyasPaperPayload = {
      version: 1,
      mode: "paper",
      questions: [
        {
          number: 1,
          stemEn: "The basic unit of life is:",
          stemUr: "زندگی کی بنیادی اکائی ہے:",
          optionsEn: ["Tissue", "Organ", "Cell", "Organism"],
          optionsUr: ["بافت", "عضو", "خلیہ", "جاندار"],
          marks: 1,
          difficulty: "easy",
          smartSyllabus: "ptb-alp-2026",
        },
      ],
    };
    const stamped = await embedMiqyasPdfPayload(blank, payload);
    const extracted = await readMiqyasPdfPayload(stamped);
    assert.equal(extracted?.mode, "paper");
    const serialized = JSON.stringify(extracted);
    assert.equal(serialized.includes("correctOptionIndex"), false);
    assert.equal(serialized.includes("answerKeyEn"), false);
    assert.equal(serialized.includes("answerKeyUr"), false);
    const rows = rowsFromMiqyasPaperPayload(extracted as MiqyasPaperPayload, "ptb-alp-2026");
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.correctOptionIndex, null);
    assert.equal(rows[0]?.stemEn, "The basic unit of life is:");

    const ingested = await extractPdfMcqText(Buffer.from(stamped));
    assert.equal(ingested.engine, "miqyas-embedded");
    assert.equal(ingested.questions?.[0]?.correctOptionIndex, null);
    assert.equal(JSON.stringify(ingested.questions).includes("answerKey"), false);
  });
});

describe("chapter matching smoke", () => {
  it("is imported for parser suite completeness", () => {
    assert.equal(typeof matchChapter, "function");
  });
});
