import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chapterNumberFromFilename, subjectSlugFromHeader } from "@/lib/chapter-match";
import { isProfileId, profileForSubject } from "@/lib/ingest/profiles";
import { runIngestPython } from "@/lib/ingest/python";
import type { IngestDetect, IngestProfileId } from "@/lib/ingest/types";

export function detectFromHeader(headerText: string, filename: string): {
  subjectSlug: string | null;
  chapterNumber: number | null;
  profile: IngestProfileId | null;
} {
  const subjectSlug = subjectSlugFromHeader(headerText);
  const chapterNumber = chapterNumberFromFilename(filename);
  return {
    subjectSlug,
    chapterNumber,
    profile: profileForSubject(subjectSlug),
  };
}

export function detectPdf(bytes: Buffer, filename: string): IngestDetect {
  const dir = mkdtempSync(join(tmpdir(), "miqyas-ingest-detect-"));
  const pdfPath = join(dir, filename.toLowerCase().endsWith(".pdf") ? filename.replace(/[/\\]/g, "_") : "upload.pdf");
  try {
    writeFileSync(pdfPath, bytes);
    const { stdout } = runIngestPython(["--detect", "--pdf", pdfPath], 30000);
    let parsed: IngestDetect;
    try {
      parsed = JSON.parse(stdout) as IngestDetect;
    } catch (err) {
      console.error("[ingest detect] invalid extractor output", err, stdout.slice(0, 400));
      throw new Error("The PDF could not be read.");
    }
    const fromHeader = detectFromHeader(parsed.headerText || "", filename);
    const profile = isProfileId(parsed.profile) ? parsed.profile : fromHeader.profile;
    return {
      ...parsed,
      profile,
      chapterNumber: parsed.chapterNumber ?? fromHeader.chapterNumber,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
