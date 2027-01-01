import { spawnSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { inflateSync } from "zlib";
import { cleanPdfText, emptyOptions, type PdfExtractLine, type PdfMcqRow } from "@/lib/pdf-mcq";
import { ingestPythonEnv } from "@/lib/ingest/python";
import { pythonCandidates } from "@/lib/python-bin";
import {
  answerKeyTextFromPayload,
  readMiqyasPdfPayload,
  rowsFromMiqyasPaperPayload,
} from "@/lib/miqyas-pdf-payload";
import { PDFDocument } from "pdf-lib";

export type ExtractedPdfText = {
  pageCount: number;
  text: string;
  lines: PdfExtractLine[];
  pageTexts?: string[];
  questions?: PdfMcqRow[];
  engine: "pymupdf" | "pdfjs" | "biology-table" | "miqyas-embedded";
};

function pythonCommands() {
  return pythonCandidates().map((bin) => ({ bin, prefix: bin === "py" ? ["-3"] : [] }));
}

function runPython(script: string, pdfPath: string, extraArgs: string[] = []) {
  for (const command of pythonCommands()) {
    const result = spawnSync(command.bin, [...command.prefix, script, ...extraArgs, pdfPath], {
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 20 * 1024 * 1024,
      env: ingestPythonEnv(),
    });
    if (result.status === 0 && result.stdout.trim()) return result.stdout;
  }
  return null;
}

function letterIndex(letter: string) {
  const upper = letter.toUpperCase();
  if (upper === "A") return 0;
  if (upper === "B") return 1;
  if (upper === "C") return 2;
  if (upper === "D") return 3;
  return null;
}

function rowsFromTableQuestions(
  questions: {
    number: number;
    stemEn: string;
    stemUr: string;
    optionsEn: string[];
    optionsUr: string[];
    answer: string;
    urduPairing?: string;
  }[],
  smartSyllabus: string,
): PdfMcqRow[] {
  return questions.map((question, index) => {
    const optionsEn = emptyOptions();
    const optionsUr = emptyOptions();
    question.optionsEn.slice(0, 4).forEach((value, optionIndex) => {
      optionsEn[optionIndex] = cleanPdfText(value);
    });
    question.optionsUr.slice(0, 4).forEach((value, optionIndex) => {
      optionsUr[optionIndex] = cleanPdfText(value);
    });
    const correct = letterIndex(question.answer);
    const reasons: string[] = [];
    if (!question.stemEn && !question.stemUr) reasons.push(`Question ${question.number}: no stem matched a clean pattern.`);
    if (optionsEn.some((item) => !item) && optionsUr.some((item) => !item)) {
      reasons.push(`Question ${question.number}: options A–D were incomplete.`);
    }
    if (question.stemEn && optionsEn.every((item) => !item)) {
      reasons.push(`Question ${question.number}: needs_human_review: English options are empty while an English stem is present.`);
    }
    const enKeys = optionsEn.map((item) => item.trim().toLowerCase()).filter(Boolean);
    if (enKeys.length === 4 && new Set(enKeys).size !== 4) {
      reasons.push(`Question ${question.number}: needs_human_review: English options must be unique within the MCQ.`);
    }
    if (correct === null) reasons.push(`Question ${question.number}: answer key was missing or ambiguous.`);
    if (question.urduPairing === "unpaired") {
      reasons.push(`Question ${question.number}: needs_human_review: Urdu text could not be paired with this question number.`);
    }
    return {
      localId: `pdf-${question.number}-${index + 1}`,
      stemEn: cleanPdfText(question.stemEn),
      stemUr: cleanPdfText(question.stemUr),
      optionsEn,
      optionsUr,
      correctOptionIndex: correct,
      difficulty: "medium",
      marks: 1,
      smartSyllabus,
      needsReview: reasons.length > 0,
      reviewReasons: [...new Set(reasons)],
      duplicateMatch: null,
      duplicateAction: "skip",
    };
  });
}

type TextItem = { str: string; x: number; y: number };

const OMR_MARKERS = ["omr", "bubble sheet", "shade the correct circle", "answer sheet"];

function decodeActualHex(hex: string) {
  const raw = hex.replace(/\s+/g, "");
  if (raw.toUpperCase().startsWith("FEFF")) {
    let out = "";
    for (let i = 4; i + 4 <= raw.length; i += 4) {
      out += String.fromCharCode(Number.parseInt(raw.slice(i, i + 4), 16));
    }
    return cleanPdfText(out);
  }
  return "";
}

function usableActual(text: string) {
  const letters = text.match(/[\u0600-\u06FF]/g) ?? [];
  return letters.length >= 2 && text.length >= 3;
}

function isArabic(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

function isLatin(text: string) {
  return /[A-Za-z]/.test(text);
}

function isOmrLine(text: string) {
  const compact = text.replace(/\s+/g, " ").trim().toLowerCase();
  if (OMR_MARKERS.some((marker) => compact.includes(marker))) return true;
  return /\d+\s*[.)]?\s*a\s*b\s*c\s*d/i.test(compact);
}

function pageLooksLikeOmr(lines: PdfExtractLine[]) {
  if (lines.some((line) => /\([A-D]\)/.test(line.text))) return false;
  const text = lines.map((line) => line.text).join("\n").toLowerCase();
  if (OMR_MARKERS.some((marker) => text.includes(marker))) return true;
  const bubbles = lines.filter((line) => /\d+\s*[.)]?\s*a\s*b\s*c\s*d/i.test(line.text)).length;
  return bubbles >= 4;
}

function dropOmrTail(lines: PdfExtractLine[]) {
  const kept: PdfExtractLine[] = [];
  for (const line of lines) {
    if (isOmrLine(line.text)) break;
    kept.push(line);
  }
  return kept;
}

function mergeActualText(lines: PdfExtractLine[], actuals: string[]) {
  if (!actuals.length) return lines;
  const merged: PdfExtractLine[] = [];
  let cursor = 0;
  for (const line of lines) {
    if (isArabic(line.text) && cursor < actuals.length && (actuals[cursor]?.length ?? 0) >= Math.max(3, Math.floor(line.text.length / 2))) {
      const text = actuals[cursor] ?? line.text;
      cursor += 1;
      merged.push({ text, y: line.y, spans: [{ text, x: line.spans[0]?.x ?? 0, y: line.y }] });
      continue;
    }
    merged.push(line);
  }
  for (const text of actuals.slice(cursor)) {
    merged.push({ text, y: 0, spans: [{ text, x: 0, y: 0 }] });
  }
  return merged.filter((line, index) => index === 0 || line.text !== merged[index - 1]?.text);
}

function pdfStreams(buffer: Buffer) {
  const latin = buffer.toString("latin1");
  const streams: string[] = [];
  let idx = 0;
  while (idx < latin.length) {
    const streamAt = latin.indexOf("stream", idx);
    if (streamAt < 0) break;
    if (streamAt >= 3 && latin.slice(streamAt - 3, streamAt) === "end") {
      idx = streamAt + 6;
      continue;
    }
    let start = streamAt + 6;
    if (latin[start] === "\r") start += 1;
    if (latin[start] === "\n") start += 1;
    const end = latin.indexOf("endstream", start);
    if (end < 0) break;
    let slice = buffer.subarray(start, end);
    while (slice.length && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) {
      slice = slice.subarray(0, slice.length - 1);
    }
    const header = latin.slice(Math.max(0, streamAt - 240), streamAt);
    let decoded = slice.toString("latin1");
    if (/FlateDecode/.test(header)) {
      try {
        decoded = inflateSync(slice).toString("latin1");
      } catch {
        decoded = "";
      }
    }
    if (decoded) streams.push(decoded);
    idx = end + 9;
  }
  return streams;
}

function actualTextLines(buffer: Buffer) {
  const lines: string[] = [];
  for (const stream of pdfStreams(buffer)) {
    for (const match of stream.matchAll(/\/ActualText\s*<([0-9A-Fa-f]+)>/g)) {
      const text = decodeActualHex(match[1] ?? "");
      if (usableActual(text)) lines.push(text);
    }
  }
  return lines;
}

function groupLines(items: TextItem[]): PdfExtractLine[] {
  const lines: { y: number; spans: { text: string; x: number; y: number }[] }[] = [];
  for (const item of items) {
    const text = cleanPdfText(item.str);
    if (!text) continue;
    const current = lines[lines.length - 1];
    // Same-line Nastaleeq spans can sit on different raw y values.
    // Compare against the first item on the line and never re-sort that line by y.
    if (current && Math.abs(item.y - current.y) <= 7) {
      current.spans.push({ text, x: item.x, y: item.y });
      continue;
    }
    lines.push({ y: item.y, spans: [{ text, x: item.x, y: item.y }] });
  }
  return lines
    .slice()
    .sort((a, b) => b.y - a.y)
    .map((line) => {
      const joined = line.spans.map((span) => span.text).join(" ");
      const spans =
        isArabic(joined) && !isLatin(joined) ? line.spans.slice().sort((a, b) => b.x - a.x) : line.spans;
      return {
        text: cleanPdfText(spans.map((span) => span.text).join(" ")),
        y: line.y,
        spans,
      };
    })
    .filter((line) => line.text);
}

async function extractWithPdfJs(buffer: Buffer): Promise<ExtractedPdfText> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loading = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const doc = await loading.promise;
  if (doc.numPages < 1) throw new Error("PDF has no pages");
  const lines: PdfExtractLine[] = [];
  const pageTexts: string[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const items: TextItem[] = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const transform = "transform" in item ? item.transform : [1, 0, 0, 1, 0, 0];
      items.push({
        str: item.str,
        x: Number(transform[4] ?? 0),
        y: Number(transform[5] ?? 0),
      });
    }
    const pageLines = dropOmrTail(groupLines(items));
    pageTexts.push(pageLines.map((line) => line.text).join("\n"));
    if (pageLooksLikeOmr(pageLines)) continue;
    lines.push(...pageLines);
  }
  await doc.destroy();
  const merged = mergeActualText(lines, actualTextLines(buffer));
  return { pageCount: doc.numPages, text: merged.map((line) => line.text).join("\n"), lines: merged, pageTexts, engine: "pdfjs" };
}

function extractTablePdf(pdfPath: string, smartSyllabus: string): ExtractedPdfText | null {
  const script = join(process.cwd(), "scripts", "extract-biology-mcqs.py");
  for (const command of pythonCommands()) {
    const result = spawnSync(command.bin, [...command.prefix, script, "--pdf", pdfPath], {
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 20 * 1024 * 1024,
      env: ingestPythonEnv(),
    });
    if (result.status === 3) return null;
    if (result.status === 0 && result.stdout.trim()) {
      const parsed = JSON.parse(result.stdout) as {
        pageCount: number;
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
        }[];
        headerText?: string;
      };
      if (!parsed.questions?.length) return null;
      const questions = rowsFromTableQuestions(parsed.questions, smartSyllabus);
      return {
        pageCount: parsed.pageCount,
        text: [parsed.headerText, ...questions.map((row) => row.stemEn)].filter(Boolean).join("\n"),
        lines: [],
        questions,
        engine: "biology-table",
      };
    }
  }
  return null;
}

function flagIndependentFailures(pdfPath: string, extracted: ExtractedPdfText): ExtractedPdfText {
  if (!extracted.questions?.length) return extracted;
  const payload = {
    questions: extracted.questions.map((row) => {
      const match = row.localId.match(/pdf-(\d+)-/);
      return {
        number: match ? Number(match[1]) : 0,
        stemEn: row.stemEn,
        stemUr: row.stemUr,
        optionsEn: row.optionsEn,
        optionsUr: row.optionsUr,
        answer: row.correctOptionIndex === null ? "" : "ABCD"[row.correctOptionIndex] ?? "",
      };
    }),
  };
  const script = join(process.cwd(), "scripts", "ingest-independent-check.py");
  for (const command of pythonCommands()) {
    const result = spawnSync(command.bin, [...command.prefix, script, pdfPath], {
      encoding: "utf8",
      input: JSON.stringify(payload),
      timeout: 60000,
      maxBuffer: 20 * 1024 * 1024,
      env: ingestPythonEnv(),
    });
    if (result.status !== 0 || !result.stdout.trim()) continue;
    const checked = JSON.parse(result.stdout) as { failures: { number: number; reasons: string[] }[] };
    const failed = new Map(checked.failures.map((item) => [item.number, item.reasons]));
    const questions = extracted.questions.map((row) => {
      const match = row.localId.match(/pdf-(\d+)-/);
      const number = match ? Number(match[1]) : 0;
      const reasons = failed.get(number);
      if (!reasons?.length) return row;
      const reviewReasons = [...row.reviewReasons, `Question ${number}: needs_human_review: independent check failed (${reasons[0]}).`];
      return { ...row, needsReview: true, reviewReasons: [...new Set(reviewReasons)] };
    });
    return { ...extracted, questions };
  }
  return extracted;
}

function extractWithPython(buffer: Buffer, smartSyllabus: string, allowTable: boolean): ExtractedPdfText | null {
  const dir = mkdtempSync(join(tmpdir(), "miqyas-pdf-mcq-"));
  const pdfPath = join(dir, "upload.pdf");
  try {
    writeFileSync(pdfPath, buffer);
    const table = allowTable ? extractTablePdf(pdfPath, smartSyllabus) : null;
    if (table) return flagIndependentFailures(pdfPath, table);
    const script = join(process.cwd(), "scripts", "extract-pdf-mcq-text.py");
    const stdout = runPython(script, pdfPath);
    if (stdout) {
      const parsed = JSON.parse(stdout) as {
        pageCount: number;
        text: string;
        pages?: { lines: PdfExtractLine[] }[];
      };
      const lines = (parsed.pages ?? []).flatMap((page) => page.lines ?? []);
      const pageTexts = (parsed.pages ?? []).map((page) => (page.lines ?? []).map((line) => line.text).join("\n"));
      return {
        pageCount: parsed.pageCount,
        text: cleanPdfText(parsed.text),
        lines: lines.length ? lines : parsed.text.split("\n").map((text) => ({ text, y: 0, spans: [] })),
        pageTexts: pageTexts.length ? pageTexts : undefined,
        engine: "pymupdf",
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function extractEmbeddedPayload(buffer: Buffer, smartSyllabus: string): Promise<ExtractedPdfText | null> {
  const payload = await readMiqyasPdfPayload(new Uint8Array(buffer));
  if (!payload) return null;
  let pageCount = 1;
  try {
    const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
    pageCount = Math.max(1, pdf.getPageCount());
  } catch {
    pageCount = 1;
  }
  if (payload.mode === "key") {
    const text = answerKeyTextFromPayload(payload);
    return { pageCount, text, lines: [], engine: "miqyas-embedded" };
  }
  const questions = rowsFromMiqyasPaperPayload(payload, smartSyllabus);
  if (!questions.length) return null;
  const text = questions.map((row) => [row.stemEn, row.stemUr].filter(Boolean).join("\n")).join("\n");
  return { pageCount, text, lines: [], questions, engine: "miqyas-embedded" };
}

export async function extractPdfMcqText(
  buffer: Buffer,
  smartSyllabus = "ptb-alp-2026",
  allowTable = true,
): Promise<ExtractedPdfText> {
  const embedded = await extractEmbeddedPayload(buffer, smartSyllabus);
  if (embedded) return embedded;
  const python = extractWithPython(buffer, smartSyllabus, allowTable);
  if (process.env.MIQYAS_PDF_ENGINE !== "pdfjs" && python && python.pageCount > 0) return python;
  return extractWithPdfJs(buffer);
}

export async function extractPdfPlainText(buffer: Buffer): Promise<ExtractedPdfText> {
  const python = extractWithPython(buffer, "ptb-alp-2026", false);
  if (process.env.MIQYAS_PDF_ENGINE !== "pdfjs" && python && python.pageCount > 0) return python;
  return extractWithPdfJs(buffer);
}
