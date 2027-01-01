import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { importSourceOf } from "../src/lib/import-source";

describe("import source mapping", () => {
  it("counts Word, Excel, and CSV as office", () => {
    assert.equal(importSourceOf("paper.docx"), "office");
    assert.equal(importSourceOf("paper.doc"), "office");
    assert.equal(importSourceOf("marks.xlsx"), "office");
    assert.equal(importSourceOf("marks.xls"), "office");
    assert.equal(importSourceOf("rows.csv"), "office");
    assert.equal(importSourceOf("smart-import-job", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"), "office");
    assert.equal(importSourceOf("smart-import-job", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"), "office");
    assert.equal(importSourceOf("smart-import-job", "text/csv"), "office");
  });

  it("counts scans and photos as scan, and PDFs as pdf", () => {
    assert.equal(importSourceOf("page.png"), "scan");
    assert.equal(importSourceOf("page.jpg"), "scan");
    assert.equal(importSourceOf("scan-upload.pdf"), "scan");
    assert.equal(importSourceOf("photo", "image/jpeg"), "scan");
    assert.equal(importSourceOf("chapter.pdf"), "pdf");
    assert.equal(importSourceOf("chapter", "application/pdf"), "pdf");
  });
});
