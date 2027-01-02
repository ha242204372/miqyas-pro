import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { isMissingPymupdf, PDF_READER_MISSING_MESSAGE } from "../src/lib/pdf-reader";
import { extractImportFile } from "../src/lib/smart-import/extract";

describe("missing pymupdf PDF import", () => {
  it("recognizes a missing pymupdf import error", () => {
    assert.equal(isMissingPymupdf("ModuleNotFoundError: No module named 'pymupdf'"), true);
    assert.equal(isMissingPymupdf("The PDF could not be read."), false);
  });

  it("returns a distinct setup error when pymupdf is missing", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "miqyas-no-pymupdf-"));
    const stubBody = "#!/bin/sh\necho \"ModuleNotFoundError: No module named 'pymupdf'\" >&2\nexit 1\n";
    for (const name of ["python3", "python", "py"]) {
      const stub = path.join(dir, name);
      writeFileSync(stub, stubBody);
      chmodSync(stub, 0o755);
    }
    const script = `
      import { extractImportFile } from "./src/lib/smart-import/extract.ts";
      import { readFileSync } from "node:fs";
      const result = await extractImportFile({
        bytes: readFileSync("tests/fixtures/smart-import/english-mcq.pdf"),
        fileName: "english-mcq.pdf",
        mimeType: "application/pdf",
        subjectSlug: "english",
        chapterId: "chapter",
        existing: [],
        jobId: "job",
        fileId: "file",
      });
      process.stdout.write(JSON.stringify(result));
    `;
    const ran = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        MIQYAS_PYTHON: path.join(dir, "python3"),
        PATH: `${dir}${path.delimiter}${process.env.PATH ?? ""}`,
      },
    });
    assert.equal(ran.status, 0, ran.stderr || ran.stdout);
    const result = JSON.parse(ran.stdout) as { status: string; error: string | null };
    assert.equal(result.status, "failed");
    assert.equal(result.error, PDF_READER_MISSING_MESSAGE);
    assert.doesNotMatch(result.error ?? "", /file could not be read/i);
  });

  it("keeps the unreadable-file path for a corrupt PDF", async () => {
    await assert.rejects(
      () =>
        extractImportFile({
          bytes: Buffer.from("%PDF-1.4 this is not a real pdf"),
          fileName: "broken.pdf",
          mimeType: "application/pdf",
          subjectSlug: "english",
          chapterId: "chapter",
          existing: [],
          jobId: "job",
          fileId: "file",
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.notEqual(err.message, PDF_READER_MISSING_MESSAGE);
        return true;
      },
    );
    const fixture = readFileSync("tests/fixtures/smart-import/english-mcq.pdf");
    assert.ok(fixture.length > 0);
  });
});
