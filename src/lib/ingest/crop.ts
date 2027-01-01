import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { cachedCropPath, cachedPdfPath, readCachedCrop } from "@/lib/ingest/cache";
import { runIngestPython } from "@/lib/ingest/python";
import type { IngestQuestion } from "@/lib/ingest/types";

export function renderQuestionCrop(input: {
  pdfPath: string;
  page: number;
  bbox: [number, number, number, number];
  outPath: string;
}) {
  mkdirSync(dirname(input.outPath), { recursive: true });
  runIngestPython(
    [
      "--crop",
      "--pdf",
      input.pdfPath,
      "--page",
      String(input.page),
      "--bbox",
      input.bbox.join(","),
      "--out",
      input.outPath,
    ],
    30000,
  );
}

export function ensureCrop(hash: string, profile: string, question: IngestQuestion) {
  const cached = readCachedCrop(hash, profile, question.number);
  if (cached) return cached;
  if (!question.bbox) return null;
  const pdfPath = cachedPdfPath(hash, profile);
  if (!existsSync(pdfPath)) return null;
  const outPath = cachedCropPath(hash, profile, question.number);
  renderQuestionCrop({ pdfPath, page: question.page, bbox: question.bbox, outPath });
  return readCachedCrop(hash, profile, question.number);
}

export function writeCropsForResult(hash: string, profile: string, pdfPath: string, questions: IngestQuestion[]) {
  for (const question of questions) {
    if (!question.bbox) continue;
    const outPath = cachedCropPath(hash, profile, question.number);
    question.cropUrl = `/api/ingest/engine/crop?hash=${hash}&profile=${encodeURIComponent(profile)}&number=${question.number}`;
    if (existsSync(outPath)) continue;
    try {
      renderQuestionCrop({ pdfPath, page: question.page, bbox: question.bbox, outPath });
    } catch {
      question.cropUrl = null;
    }
  }
}
