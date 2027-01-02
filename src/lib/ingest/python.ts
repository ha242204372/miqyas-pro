import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { isMissingPymupdf, PdfReaderMissingError } from "@/lib/pdf-reader";
import { pythonCandidates } from "@/lib/python-bin";

export function ingestPythonEnv(): NodeJS.ProcessEnv {
  return { ...process.env, PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" };
}

export function publicExtractorError(raw: string, fallback = "The PDF could not be read.") {
  const text = raw.trim();
  if (!text) return fallback;
  if (/Traceback \(most recent call last\)|UnicodeEncodeError|File ".+\.py", line \d+/i.test(text)) {
    return fallback;
  }
  const first = text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? fallback;
  return first.length > 180 ? fallback : first;
}

export function runIngestPython(args: string[], timeout = 120000) {
  const script = join(process.cwd(), "scripts", "ingest-engine-extract.py");
  let lastError = "Python extractor did not run.";
  let missingPymupdf = false;
  let otherFailure = false;
  let ranPython = false;
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const result = spawnSync(bin, [...prefix, script, ...args], {
      encoding: "utf8",
      timeout,
      maxBuffer: 30 * 1024 * 1024,
      env: ingestPythonEnv(),
    });
    if (result.error && "code" in result.error && result.error.code === "ENOENT") {
      if (lastError === "Python extractor did not run.") {
        lastError = `Python was not found (${bin}).`;
      }
      continue;
    }
    ranPython = true;
    const stdout = typeof result.stdout === "string" ? result.stdout : String(result.stdout ?? "");
    const stderr = typeof result.stderr === "string" ? result.stderr : String(result.stderr ?? "");
    if (result.status === 0 && stdout.trim()) {
      return { stdout, stderr };
    }
    const details = (stderr || stdout || result.error?.message || `Extractor exited ${result.status}`).trim();
    if (isMissingPymupdf(details)) {
      missingPymupdf = true;
      console.error("[ingest python] missing dependency: pymupdf");
      lastError = details;
      continue;
    }
    otherFailure = true;
    console.error("[ingest python]", details);
    lastError = publicExtractorError(details);
  }
  if (missingPymupdf && !otherFailure && ranPython) throw new PdfReaderMissingError();
  throw new Error(lastError);
}
