import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { cleanPdfText } from "../src/lib/pdf-mcq";
import { isDocxZip, renderPaperDocx } from "../src/lib/paper-docx";
import { BUNDLE_KEY_FILES, BUNDLE_PAPER_FILES, BUNDLE_SUMMARY_FILE, isZip, renderPaperBundle } from "../src/lib/paper-bundle";
import { parseTextToPaper, TEXT_TO_PAPER_SAMPLE, paperFromTextToPaper } from "../src/lib/text-to-paper";
import { buildWhatsAppShareMessage, buildWhatsAppShareUrl, resolveShareUrl } from "../src/lib/whatsapp-share";
import type { PaperDTO } from "../src/lib/types";

function samplePaper(): PaperDTO {
  const parsed = parseTextToPaper(TEXT_TO_PAPER_SAMPLE);
  return paperFromTextToPaper({
    title: "Class 9 Biology Chapter 2",
    questions: parsed.questions,
    medium: "dual_en_ur",
    institute: "Miqyas Demo Academy",
    address: "Lahore, Pakistan",
    classLabel: "9",
    subjectLabel: "Biology",
    showOmrSheet: true,
    durationMinutes: 45,
  });
}

describe("cleanPdfText soft hyphen", () => {
  it("normalizes U+00AD soft hyphens to ASCII hyphens", () => {
    assert.equal(cleanPdfText("photo\u00adsynthesis"), "photo-synthesis");
    assert.equal(cleanPdfText("well\u00adknown\u00a0term"), "well-known term");
  });
});

describe("Text-to-Paper deterministic parser", () => {
  it("parses bilingual MCQs plus short and long questions", () => {
    const parsed = parseTextToPaper(TEXT_TO_PAPER_SAMPLE);
    assert.equal(parsed.counts.mcq, 2);
    assert.equal(parsed.counts.short, 2);
    assert.equal(parsed.counts.long, 2);
    assert.equal(parsed.medium, "dual_en_ur");
    assert.equal(parsed.questions[0]?.stemEn, "The basic unit of life is:");
    assert.deepEqual(parsed.questions[0]?.optionsEn, ["Tissue", "Organ", "Cell", "Organism"]);
    assert.equal(parsed.questions[0]?.correctOptionIndex, 2);
    assert.equal(parsed.questions[0]?.stemUr?.includes("زندگی"), true);
    assert.equal(parsed.questions[2]?.questionType, "short");
    assert.equal(parsed.questions[2]?.stemEn, "Define biodiversity.");
    assert.equal(parsed.questions[2]?.stemUr?.includes("حیاتیاتی"), true);
    assert.equal(parsed.questions[4]?.questionType, "long");
    assert.match(parsed.questions[4]?.stemEn ?? "", /five kingdoms/i);
  });

  it("parses English-only numbered MCQs without AI", () => {
    const parsed = parseTextToPaper(`1. Water boils at:
(A) 90 C
(B) 100 C
(C) 80 C
(D) 120 C
Answer: B`);
    assert.equal(parsed.counts.mcq, 1);
    assert.equal(parsed.medium, "en");
    assert.equal(parsed.questions[0]?.correctOptionIndex, 1);
  });
});

describe("DOCX generator", () => {
  it("produces a valid ZIP/OOXML package with the paper title and questions", async () => {
    const paper = samplePaper();
    const bytes = await renderPaperDocx({
      paper,
      mode: "paper",
      setLabel: "A",
      medium: "dual_en_ur",
      instituteName: "Miqyas Demo Academy",
    });
    assert.equal(isDocxZip(bytes), true);
    const files = unzipSync(bytes);
    assert.ok(files["[Content_Types].xml"]);
    assert.ok(files["word/document.xml"]);
    const xml = strFromU8(files["word/document.xml"]);
    assert.match(xml, /Class 9 Biology Chapter 2|Biology/);
    assert.match(xml, /The basic unit of life is/);
    assert.match(xml, /Define biodiversity/);
    assert.equal(xml.includes("Marking rubric"), false);
  });
});

describe("Bundle ZIP generator", () => {
  it("contains Sets A-D papers, Sets A-D keys, and a summary, with no OMR on answer keys", async () => {
    const paper = samplePaper();
    const bytes = await renderPaperBundle({
      paper,
      origin: "http://localhost:3000",
      instituteName: "Miqyas Demo Academy",
      instituteAddress: "Lahore, Pakistan",
      includeOmr: true,
    });
    assert.equal(isZip(bytes), true);
    const files = unzipSync(bytes);
    const names = Object.keys(files).sort();
    for (const name of [...BUNDLE_PAPER_FILES, ...BUNDLE_KEY_FILES, BUNDLE_SUMMARY_FILE]) {
      assert.equal(names.includes(name), true, `missing ${name}`);
    }
    assert.equal(names.length, 9);
    const summary = strFromU8(files[BUNDLE_SUMMARY_FILE]);
    assert.match(summary, /Class 9 Biology Chapter 2/);
    assert.match(summary, /OMR on answer keys: never/);

    for (const name of BUNDLE_PAPER_FILES) {
      const pdf = await PDFDocument.load(files[name]);
      assert.ok(pdf.getPageCount() >= 2, `${name} should include an OMR page`);
    }
    for (const name of BUNDLE_KEY_FILES) {
      const pdf = await PDFDocument.load(files[name]);
      assert.equal(pdf.getPageCount(), 1, `${name} must not include an OMR sheet`);
    }
  });
});

describe("WhatsApp share URL builder", () => {
  it("builds a wa.me URL with bilingual paper details and links", () => {
    const input = {
      title: "Chapter 2 Test",
      classLabel: "Class 9",
      subject: "Biology",
      marks: 42,
      url: "https://miqyas.example/ready-papers/ptb/9/biology/chapter-2",
      mockUrl: "https://miqyas.example/practice?ready=ptb/9/biology/chapter-2",
    };
    const message = buildWhatsAppShareMessage(input);
    assert.match(message, /Chapter 2 Test/);
    assert.match(message, /Class 9 · Biology/);
    assert.match(message, /42 marks/);
    assert.match(message, /Timed Mock:/);
    assert.match(message, /مقیاس پرو/);
    const href = buildWhatsAppShareUrl(input);
    assert.equal(href.startsWith("https://wa.me/?text="), true);
    assert.equal(decodeURIComponent(href.slice("https://wa.me/?text=".length)), message);
  });

  it("resolves relative share paths against origin into absolute URLs", () => {
    const origin = "http://localhost:3000";
    assert.equal(resolveShareUrl("/ready-papers/ptb/9th-class/biology/chapter-1", origin), `${origin}/ready-papers/ptb/9th-class/biology/chapter-1`);
    assert.equal(resolveShareUrl("https://miqyas.example/practice", origin), "https://miqyas.example/practice");
    const href = buildWhatsAppShareUrl(
      {
        title: "Chapter 1 Test",
        classLabel: "Class 9",
        subject: "Biology",
        marks: 23,
        url: "/ready-papers/ptb/9th-class/biology/chapter-1",
        mockUrl: "/practice?ready=ptb/9th-class/biology/chapter-1",
      },
      origin,
    );
    const message = decodeURIComponent(href.slice("https://wa.me/?text=".length));
    assert.match(message, /Paper: http:\/\/localhost:3000\/ready-papers\/ptb\/9th-class\/biology\/chapter-1/);
    assert.match(message, /Timed Mock: http:\/\/localhost:3000\/practice\?ready=ptb\/9th-class\/biology\/chapter-1/);
    assert.equal(message.includes("Paper: /ready-papers/"), false);
  });
});
