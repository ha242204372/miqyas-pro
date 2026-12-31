import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { matchDuplicate } from "@/lib/pdf-mcq";
import { repairQuestionUrdu } from "@/lib/ingest/bidi-repair";
import { fileHash, readCachedParse, writeCachedParse } from "@/lib/ingest/cache";
import { confidenceFromReasons, isReadyScore } from "@/lib/ingest/confidence";
import { writeCropsForResult } from "@/lib/ingest/crop";
import { detectPdf } from "@/lib/ingest/detect";
import { letterIndex, runRowGates } from "@/lib/ingest/gates";
import { isProfileId } from "@/lib/ingest/profiles";
import { runIngestPython } from "@/lib/ingest/python";
import type {
  GlyphFlags,
  IngestDetect,
  IngestDuplicateMatch,
  IngestParseResult,
  IngestProfileId,
  IngestQuestion,
  IngestSummary,
  RawExtractQuestion,
} from "@/lib/ingest/types";

const EMPTY_GLYPHS: GlyphFlags = {
  superscript: false,
  subscript: false,
  times: false,
  sqrt: false,
  logBase: false,
};

function four(values: string[] | undefined): [string, string, string, string] {
  return [0, 1, 2, 3].map((index) => String(values?.[index] ?? "").trim()) as [string, string, string, string];
}

export function summarize(questions: IngestQuestion[]): IngestSummary {
  return {
    total: questions.length,
    ready: questions.filter((row) => row.bucket === "ready").length,
    needsFix: questions.filter((row) => row.bucket === "needs_fix").length,
    alreadyInBank: questions.filter((row) => row.bucket === "already_in_bank").length,
  };
}

export function evaluateQuestion(
  raw: RawExtractQuestion,
  index: number,
  existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[] = [],
  chapterId = "",
): IngestQuestion {
  const repaired = repairQuestionUrdu({
    stemEn: String(raw.stemEn ?? "").trim(),
    stemUr: String(raw.stemUr ?? "").trim(),
    optionsEn: four(raw.optionsEn),
    optionsUr: four(raw.optionsUr),
  });
  const correctOptionIndex = letterIndex(String(raw.answer ?? ""));
  const extractorReasons = raw.valid === false ? [...(raw.reasons ?? [])] : [];
  const draft = {
    stemEn: repaired.stemEn,
    stemUr: repaired.stemUr,
    optionsEn: repaired.optionsEn,
    optionsUr: repaired.optionsUr,
    correctOptionIndex,
    glyphs: raw.glyphs ?? EMPTY_GLYPHS,
    extractorReasons,
  };
  const reasons = runRowGates(draft);
  const confidence = confidenceFromReasons(reasons);
  const duplicateMatch: IngestDuplicateMatch | null = existing.length
    ? matchDuplicate({ stemEn: repaired.stemEn, stemUr: repaired.stemUr }, existing, chapterId)
    : null;
  const ready = isReadyScore(confidence, reasons);
  const bucket = duplicateMatch ? "already_in_bank" : ready ? "ready" : "needs_fix";
  const bbox = Array.isArray(raw.bbox) && raw.bbox.length === 4 ? (raw.bbox as [number, number, number, number]) : null;
  return {
    localId: `q-${raw.number || index + 1}`,
    number: Number(raw.number || index + 1),
    stemEn: repaired.stemEn,
    stemUr: repaired.stemUr,
    optionsEn: repaired.optionsEn,
    optionsUr: repaired.optionsUr,
    correctOptionIndex,
    answer: correctOptionIndex === null ? "" : "ABCD"[correctOptionIndex] ?? "",
    difficulty: "medium",
    marks: 1,
    page: Number(raw.page || 1),
    bbox,
    glyphs: raw.glyphs ?? EMPTY_GLYPHS,
    confidence,
    bucket,
    reasons,
    extractorReasons,
    duplicateMatch,
    duplicateAction: "skip",
    cropUrl: null,
  };
}

export function reevaluateQuestions(
  questions: IngestQuestion[],
  existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[] = [],
  chapterId = "",
) {
  return questions.map((row, index) =>
    evaluateQuestion(
      {
        number: row.number,
        stemEn: row.stemEn,
        stemUr: row.stemUr,
        optionsEn: row.optionsEn,
        optionsUr: row.optionsUr,
        answer: row.answer || (row.correctOptionIndex === null ? "" : "ABCD"[row.correctOptionIndex] ?? ""),
        page: row.page,
        bbox: row.bbox,
        glyphs: row.glyphs,
        valid: true,
        reasons: [],
      },
      index,
      existing,
      chapterId,
    ),
  );
}

function extractRaw(pdfPath: string, profile: IngestProfileId, progress: boolean) {
  const args = ["--pdf", pdfPath, "--profile", profile];
  if (progress) args.push("--progress");
  const { stdout, stderr } = runIngestPython(args);
  const parsed = JSON.parse(stdout) as {
    profile: string;
    engine: string;
    pageCount: number;
    headerText: string;
    detect: IngestDetect;
    questions: RawExtractQuestion[];
  };
  const events = stderr
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as Record<string, unknown>];
      } catch {
        return [];
      }
    });
  return { parsed, events };
}

export type ParsePdfInput = {
  bytes: Buffer;
  fileName: string;
  profile?: string | null;
  skipCache?: boolean;
  renderCrops?: boolean;
  existing?: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[];
  chapterId?: string;
  onProgress?: (event: Record<string, unknown>) => void;
};

export async function parseIngestPdf(input: ParsePdfInput): Promise<IngestParseResult> {
  const hash = fileHash(input.bytes);
  const detect = detectPdf(input.bytes, input.fileName);
  const profile = isProfileId(input.profile) ? input.profile : detect.profile;
  if (!profile) {
    throw new Error("Could not detect a parser profile. Choose a profile and parse again.");
  }

  if (!input.skipCache) {
    const cached = readCachedParse(hash, profile);
    if (cached) {
      const questions = input.existing?.length
        ? reevaluateQuestions(cached.questions, input.existing, input.chapterId ?? "")
        : cached.questions;
      if (input.renderCrops !== false && questions.some((row) => row.bbox && !row.cropUrl)) {
        const dir = mkdtempSync(join(tmpdir(), "miqyas-ingest-crop-"));
        const pdfPath = join(dir, "upload.pdf");
        try {
          writeFileSync(pdfPath, input.bytes);
          writeCachedParse({ ...cached, questions }, input.bytes);
          writeCropsForResult(hash, profile, pdfPath, questions);
          writeCachedParse({ ...cached, questions }, input.bytes);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      }
      return { ...cached, cached: true, questions, summary: summarize(questions), saved: false };
    }
  }

  const dir = mkdtempSync(join(tmpdir(), "miqyas-ingest-parse-"));
  const safeName = input.fileName.toLowerCase().endsWith(".pdf") ? input.fileName.replace(/[/\\]/g, "_") : "upload.pdf";
  const pdfPath = join(dir, safeName);
  try {
    writeFileSync(pdfPath, input.bytes);
    input.onProgress?.({ type: "progress", stage: "queued", fileHash: hash, profile });
    const { parsed, events } = extractRaw(pdfPath, profile, Boolean(input.onProgress));
    for (const event of events) input.onProgress?.(event);
    const questions = (parsed.questions ?? []).map((row, index) =>
      evaluateQuestion(row, index, input.existing ?? [], input.chapterId ?? ""),
    );
    const result: IngestParseResult = {
      saved: false,
      cached: false,
      fileHash: hash,
      fileName: input.fileName,
      profile,
      engine: parsed.engine || profile,
      pageCount: parsed.pageCount || detect.pageCount,
      headerText: parsed.headerText || detect.headerText,
      detect: { ...detect, profile },
      summary: summarize(questions),
      questions,
    };
    writeCachedParse(result, input.bytes);
    if (input.renderCrops !== false) {
      writeCropsForResult(hash, profile, pdfPath, result.questions);
      writeCachedParse(result, input.bytes);
    }
    input.onProgress?.({ type: "progress", stage: "done", summary: result.summary });
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
