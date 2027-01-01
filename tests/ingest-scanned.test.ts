import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { detectPdf } from "../src/lib/ingest/detect";
import { parseIngestPdf } from "../src/lib/ingest/parse";
import { SCANNED_PDF_MESSAGE, SCANNED_PDF_STATUS, scannedPdfBody, ScannedPdfError } from "../src/lib/ingest/scanned";
import { pythonCandidates } from "../src/lib/python-bin";

function writeScannedPdf(target: string) {
  const script = `
import pymupdf
src = pymupdf.open()
page = src.new_page(width=595, height=842)
page.draw_rect(page.rect, color=(0.9, 0.9, 0.9), fill=(0.95, 0.95, 0.95))
pix = page.get_pixmap(dpi=72)
out = pymupdf.open()
image_page = out.new_page(width=page.rect.width, height=page.rect.height)
image_page.insert_image(image_page.rect, pixmap=pix)
out.save(${JSON.stringify(target)})
assert "".join(image_page.get_text().split()) == ""
`;
  let last = "Python was not found.";
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const result = spawnSync(bin, [...prefix, "-c", script], { encoding: "utf8" });
    if (result.status === 0) return;
    last = result.stderr || result.stdout || last;
  }
  throw new Error(last);
}

describe("scanned PDF ingest", () => {
  it("returns a typed error for an image-only PDF and does not invent questions", async () => {
    const dir = mkdtempSync(join(tmpdir(), "miqyas-scanned-"));
    const pdfPath = join(dir, "scanned.pdf");
    try {
      writeScannedPdf(pdfPath);
      const bytes = readFileSync(pdfPath);
      assert.throws(() => detectPdf(bytes, "scanned.pdf"), (err: unknown) => {
        assert.ok(err instanceof ScannedPdfError);
        assert.equal(err.message, SCANNED_PDF_MESSAGE);
        return true;
      });
      await assert.rejects(
        () => parseIngestPdf({ bytes, fileName: "scanned.pdf", profile: "chemistry-tech-urdu", skipCache: true, renderCrops: false }),
        (err: unknown) => {
          assert.ok(err instanceof ScannedPdfError);
          assert.equal((err as ScannedPdfError).code, "scanned_pdf");
          assert.equal((err as Error).message, SCANNED_PDF_MESSAGE);
          return true;
        },
      );
      const sampleBytes = readFileSync(join(process.cwd(), "tests/fixtures/gap-scanned-image-only.pdf"));
      assert.throws(() => detectPdf(sampleBytes, "gap-scanned-image-only.pdf"), ScannedPdfError);
      assert.deepEqual(scannedPdfBody(), { status: SCANNED_PDF_STATUS, message: SCANNED_PDF_MESSAGE });
      const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
      if (origin) {
        const login = await fetch(`${origin}/api/auth/demo`, { method: "POST" });
        const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
        const form = new FormData();
        form.set("file", new File([sampleBytes], "gap-scanned-image-only.pdf", { type: "application/pdf" }));
        const detect = await fetch(`${origin}/api/ingest/engine/detect`, { method: "POST", headers: { cookie }, body: form });
        assert.equal(detect.status, 200);
        assert.deepEqual(await detect.json(), { status: SCANNED_PDF_STATUS, message: SCANNED_PDF_MESSAGE });
        const parseForm = new FormData();
        parseForm.set("file", new File([sampleBytes], "gap-scanned-image-only.pdf", { type: "application/pdf" }));
        parseForm.set("profile", "chemistry-tech-urdu");
        const parse = await fetch(`${origin}/api/ingest/engine/parse`, { method: "POST", headers: { cookie }, body: parseForm });
        assert.equal(parse.status, 200);
        assert.deepEqual(await parse.json(), { status: SCANNED_PDF_STATUS, message: SCANNED_PDF_MESSAGE });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
