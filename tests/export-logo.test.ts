import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { unzipSync } from "fflate";
import { pdfHasEmbeddedImage, resolveExportLogo } from "../src/lib/export-logo";
import { renderPaperPdfFallback } from "../src/lib/paper-pdf-fallback";
import { renderPaperDocx } from "../src/lib/paper-docx";
import { BUNDLE_KEY_FILES, BUNDLE_PAPER_FILES, renderPaperBundle } from "../src/lib/paper-bundle";
import { parseTextToPaper, TEXT_TO_PAPER_SAMPLE, paperFromTextToPaper } from "../src/lib/text-to-paper";
import type { PaperDTO } from "../src/lib/types";

function samplePaper(): PaperDTO {
  const parsed = parseTextToPaper(TEXT_TO_PAPER_SAMPLE);
  return paperFromTextToPaper({
    title: "Class 9 Biology Chapter 1",
    questions: parsed.questions,
    medium: "dual_en_ur",
    institute: "Miqyas Demo Academy",
    address: "Lahore, Pakistan",
    classLabel: "9",
    subjectLabel: "Biology",
    showOmrSheet: false,
    durationMinutes: 45,
  });
}

describe("export branding logo", () => {
  it("loads the PNG raster of /logo.svg", async () => {
    const logo = await resolveExportLogo("/logo.svg");
    assert.ok(logo);
    assert.equal(logo?.mime, "png");
    assert.equal(logo?.bytes.subarray(0, 4).toString("hex"), "89504e47");
  });

  it("embeds the logo image in the PDF, the DOCX media folder, and every Sets A-D PDF", async () => {
    const paper = samplePaper();
    const pdf = await renderPaperPdfFallback({
      paper,
      mode: "paper",
      setLabel: "A",
      instituteName: "Miqyas Demo Academy",
      instituteAddress: "Lahore, Pakistan",
      logoData: "/logo.svg",
    });
    assert.equal(pdfHasEmbeddedImage(pdf), true);

    const docx = await renderPaperDocx({
      paper,
      mode: "paper",
      setLabel: "A",
      instituteName: "Miqyas Demo Academy",
      logoData: "/logo.svg",
    });
    const docxFiles = unzipSync(docx);
    const media = Object.keys(docxFiles).filter((name) => name.startsWith("word/media/"));
    assert.ok(media.length >= 1, "DOCX is missing word/media");
    assert.equal(Buffer.from(docxFiles[media[0]].subarray(0, 4)).toString("hex"), "89504e47");

    const zip = await renderPaperBundle({
      paper,
      origin: "http://localhost:3000",
      instituteName: "Miqyas Demo Academy",
      instituteAddress: "Lahore, Pakistan",
      logoData: "/logo.svg",
      includeOmr: false,
    });
    const files = unzipSync(zip);
    for (const name of [...BUNDLE_PAPER_FILES, ...BUNDLE_KEY_FILES]) {
      assert.equal(pdfHasEmbeddedImage(files[name]), true, `${name} is missing the logo image`);
    }
  });
});
