import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ingestPythonEnv } from "@/lib/ingest/python";
import { pythonCandidates } from "@/lib/python-bin";

export type PdfWord = { text: string; x0: number; y0: number; x1: number; y1: number };
export type RasterPage = {
  pageNumber: number;
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
  png: Buffer;
  words: PdfWord[];
};

const DPI = 150;
const PAD = 10;

function runRaster(pdfPath: string, outDir: string) {
  const script = join(process.cwd(), "scripts", "rasterize-pdf-pages.py");
  let last = "PyMuPDF could not render this PDF.";
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const result = spawnSync(bin, [...prefix, script, pdfPath, outDir, String(DPI)], {
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 20 * 1024 * 1024,
      env: ingestPythonEnv(),
    });
    if (result.error && "code" in result.error && result.error.code === "ENOENT") continue;
    if (result.status === 0 && result.stdout.trim()) return result.stdout;
    last = result.stderr.trim() || last;
  }
  throw new Error(last);
}

export function rasterizePdfPages(bytes: Buffer): RasterPage[] {
  const dir = mkdtempSync(join(tmpdir(), "miqyas-smart-import-raster-"));
  const pdfPath = join(dir, "upload.pdf");
  try {
    writeFileSync(pdfPath, bytes);
    const parsed = JSON.parse(runRaster(pdfPath, dir)) as {
      pages: Array<Omit<RasterPage, "png"> & { file: string }>;
    };
    return parsed.pages.map((page) => ({
      pageNumber: page.pageNumber,
      width: page.width,
      height: page.height,
      imageWidth: page.imageWidth,
      imageHeight: page.imageHeight,
      png: readFileSync(join(dir, page.file)),
      words: page.words,
    }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function tokens(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function questionStart(text: string) {
  return /^\d{1,3}[).:]?$/.test(text.trim());
}

export function locateQuestionBBox(
  stem: string,
  options: string[],
  words: PdfWord[],
  pageWidth: number,
  pageHeight: number,
): [number, number, number, number] | null {
  const stemTokens = tokens(stem);
  if (!stemTokens.length || !words.length) return null;
  const wordTokens = words.map((word) => tokens(word.text)[0] ?? "");
  let start = -1;
  for (let i = 0; i < wordTokens.length; i += 1) {
    if (wordTokens[i] !== stemTokens[0]) continue;
    const matched = stemTokens.every((token, offset) => wordTokens[i + offset] === token);
    if (matched || stemTokens.slice(0, 3).every((token, offset) => wordTokens[i + offset] === token)) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  if (start > 0 && questionStart(words[start - 1]?.text ?? "")) start -= 1;

  let end = Math.min(words.length - 1, start + Math.max(stemTokens.length, 1) - 1);
  const optionTokens = options.flatMap((option) => tokens(option));
  for (let i = end + 1; i < words.length; i += 1) {
    if (questionStart(words[i]?.text ?? "") && i > start + 1) break;
    end = i;
    const seen = wordTokens.slice(start, end + 1).join(" ");
    if (optionTokens.length && optionTokens.every((token) => seen.includes(token)) && i > start + stemTokens.length) {
      const next = words[i + 1]?.text ?? "";
      if (!next || questionStart(next) || /^answer$/i.test(next)) break;
    }
  }
  // Keep the printed answer line with the question when it sits directly under the options.
  if (end + 1 < words.length && /^answer:?$/i.test(words[end + 1]?.text ?? "")) {
    end = Math.min(words.length - 1, end + 2);
  }

  const slice = words.slice(start, end + 1);
  const x0 = Math.max(0, Math.min(...slice.map((word) => word.x0)) - PAD);
  const y0 = Math.max(0, Math.min(...slice.map((word) => word.y0)) - PAD);
  const x1 = Math.min(pageWidth, Math.max(...slice.map((word) => word.x1)) + PAD);
  const y1 = Math.min(pageHeight, Math.max(...slice.map((word) => word.y1)) + PAD);
  if (!(x1 > x0 && y1 > y0)) return null;
  return [round(x0), round(y0), round(x1), round(y1)];
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

export function pageImageKey(jobId: string, fileId: string, pageNumber: number) {
  return `${jobId}/${fileId}/page-${pageNumber}.png`;
}
