import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { evaluateQuestion } from "@/lib/ingest/parse";
import { parseMcqText } from "@/lib/pdf-mcq";
import { extractPdfPlainText } from "@/lib/pdf-mcq-extract";
import { detectPdf } from "@/lib/ingest/detect";
import { isScannedPdfError } from "@/lib/ingest/scanned";
import { isPdfReaderMissingError, PDF_READER_MISSING_MESSAGE } from "@/lib/pdf-reader";
import type { BankDuplicateRow } from "@/lib/ingest-source-tag";
import { isArabicScript } from "@/lib/smart-import/stem-hash";
import { resolveReadyOcrProvider } from "@/lib/smart-import/factory";
import { NO_TEXT_LAYER_STATUS, type ExtractedMcqDraft, type OcrAiProvider } from "@/lib/smart-import/provider";
import { rasterizePdfPages } from "@/lib/smart-import/raster";
import { SCANNED_PDF_MESSAGE } from "@/lib/ingest/scanned";

export type DraftSource = {
  format: "pdf" | "scan" | "photo" | "docx" | "xlsx" | "csv";
  page?: number;
  paragraph?: number;
  heading?: string;
  sheet?: string;
  row?: number;
  cells?: string[];
  snippet?: string;
  pageText?: string;
  bboxNorm?: [number, number, number, number] | null;
};

export type ExtractedPage = {
  pageNumber: number;
  status: string;
  textChars: number;
  classification: string;
  error: string | null;
  pageText: string;
};

export type ExtractedSheet = {
  name: string;
  headers: string[];
  rows: string[][];
};

export type ExtractedDraft = {
  localId: string;
  number: number;
  stemEn: string;
  optionsEn: string[];
  correctOptionIndex: number | null;
  bucket: string;
  confidence: number;
  reasons: string[];
  duplicateQuestionId: string | null;
  reviewStatus: "pending" | "rejected";
  rejectReason: string | null;
  source: DraftSource;
};

const URDU_REASON = "Urdu questions are not supported in Smart Import v1. Import English MCQs only.";

function rejectUrdu(stem: string, options: string[]) {
  return isArabicScript(stem) || options.some((option) => isArabicScript(option));
}

function pageForStem(stem: string, pageTexts: string[] | undefined, fallback: number) {
  if (!pageTexts?.length || !stem.trim()) return fallback;
  const needle = stem.trim().slice(0, 48).toLowerCase();
  const index = pageTexts.findIndex((text) => text.toLowerCase().includes(needle));
  return index >= 0 ? index + 1 : fallback;
}

function paragraphForStem(stem: string, paragraphs: string[]) {
  const needle = stem.trim().slice(0, 48).toLowerCase();
  const index = paragraphs.findIndex((text) => text.toLowerCase().includes(needle));
  return index >= 0 ? index + 1 : 1;
}

function headingBefore(paragraphs: string[], paragraph: number) {
  for (let i = Math.min(paragraph, paragraphs.length) - 1; i >= 0; i -= 1) {
    const line = paragraphs[i]?.trim() ?? "";
    if (/^(chapter|unit|section)\b/i.test(line) || (line.length > 0 && line.length < 80 && !/^\d+[).]/.test(line) && !/^[A-D][).]/i.test(line))) {
      if (/chapter|unit|section/i.test(line)) return line;
    }
  }
  return "";
}

function fromParsed(
  rows: ReturnType<typeof parseMcqText>,
  existing: BankDuplicateRow[],
  chapterId: string,
  sourceFor: (row: ReturnType<typeof parseMcqText>[number], index: number) => DraftSource,
): ExtractedDraft[] {
  return rows.map((row, index) => {
    const number = Number(row.localId.match(/(\d+)/)?.[1] ?? index + 1);
    const source = sourceFor(row, index);
    if (rejectUrdu(row.stemEn || row.stemUr, [...row.optionsEn, ...row.optionsUr])) {
      return {
        localId: row.localId || `q-${number}`,
        number,
        stemEn: row.stemEn || row.stemUr,
        optionsEn: row.optionsEn,
        correctOptionIndex: row.correctOptionIndex,
        bucket: "needs_fix",
        confidence: 0,
        reasons: [URDU_REASON],
        duplicateQuestionId: null,
        reviewStatus: "rejected",
        rejectReason: URDU_REASON,
        source,
      };
    }
    const checked = evaluateQuestion(
      {
        number,
        stemEn: row.stemEn,
        stemUr: "",
        optionsEn: [...row.optionsEn],
        optionsUr: ["", "", "", ""],
        answer: row.correctOptionIndex === null ? "" : ("ABCD"[row.correctOptionIndex] ?? ""),
        page: source.page ?? 1,
        valid: row.reviewReasons.length === 0,
        reasons: row.reviewReasons,
      },
      index,
      existing,
      chapterId,
      null,
    );
    return {
      localId: checked.localId,
      number: checked.number,
      stemEn: checked.stemEn,
      optionsEn: checked.optionsEn,
      correctOptionIndex: checked.correctOptionIndex,
      bucket: checked.bucket,
      confidence: checked.confidence,
      reasons: checked.reasons,
      duplicateQuestionId: checked.duplicateMatch?.id ?? null,
      reviewStatus: "pending",
      rejectReason: null,
      source,
    };
  });
}

function sheetMatrix(sheet: XLSX.WorkSheet | undefined) {
  if (!sheet) return { headers: [] as string[], rows: [] as string[][], records: [] as Record<string, unknown>[] };
  const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, { header: 1, raw: false, defval: "" });
  const headers = (matrix[0] ?? []).map((cell) => String(cell ?? ""));
  const rows = matrix.slice(1).map((row) => headers.map((_, index) => String(row[index] ?? "")));
  const records = XLSX.utils.sheet_to_json(sheet) as Record<string, unknown>[];
  return { headers, rows, records };
}

function sheetRowsToText(rows: Record<string, unknown>[]) {
  return rows
    .map((row, index) => {
      const stem = String(row.question ?? row.stem ?? row.Question ?? row.Stem ?? "").trim();
      const options = ["A", "B", "C", "D"].map((letter) =>
        String(row[letter] ?? row[letter.toLowerCase()] ?? row[`option${letter}`] ?? row[`option_${letter.toLowerCase()}`] ?? "").trim(),
      );
      const answer = String(row.answer ?? row.Answer ?? row.key ?? "").trim();
      const lines = [`${index + 1}. ${stem}`, `A. ${options[0]}`, `B. ${options[1]}`, `C. ${options[2]}`, `D. ${options[3]}`];
      if (answer) lines.push(`Answer: ${answer}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

function pagesFromTexts(pageTexts: string[], status: string, error: string | null): ExtractedPage[] {
  const texts = pageTexts.length ? pageTexts : [""];
  return texts.map((pageText, index) => ({
    pageNumber: index + 1,
    status,
    textChars: pageText.length,
    classification: status,
    error,
    pageText,
  }));
}

const IMAGE_UNREADABLE =
  "This image can't be read automatically yet. Add the questions by hand, or upload a digital PDF, Word, Excel, or CSV file.";

function imageMime(fileName: string, mimeType: string): "image/png" | "image/jpeg" | "image/webp" {
  const name = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (mime.includes("jpeg") || name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (mime.includes("webp") || name.endsWith(".webp")) return "image/webp";
  return "image/png";
}

function fromOcrDrafts(
  drafts: ExtractedMcqDraft[],
  existing: BankDuplicateRow[],
  chapterId: string,
  sourceFor: (draft: ExtractedMcqDraft, index: number) => DraftSource,
): ExtractedDraft[] {
  return drafts.map((draft, index) => {
    const number = draft.questionNumber ?? index + 1;
    const source = sourceFor(draft, index);
    const options = [...draft.optionsEn];
    if (rejectUrdu(draft.stemEn, options) || draft.detectedLanguage === "ur" || draft.detectedLanguage === "ar") {
      return {
        localId: `q-${number}`,
        number,
        stemEn: draft.stemEn,
        optionsEn: options,
        correctOptionIndex: draft.correctOptionIndex,
        bucket: "needs_fix",
        confidence: 0,
        reasons: [URDU_REASON],
        duplicateQuestionId: null,
        reviewStatus: "rejected" as const,
        rejectReason: URDU_REASON,
        source,
      };
    }
    const checked = evaluateQuestion(
      {
        number,
        stemEn: draft.stemEn,
        stemUr: "",
        optionsEn: options,
        optionsUr: ["", "", "", ""],
        answer: draft.correctOptionIndex === null ? "" : ("ABCD"[draft.correctOptionIndex] ?? ""),
        page: source.page ?? 1,
        valid: draft.extractorReasons.length === 0,
        reasons: draft.extractorReasons,
      },
      index,
      existing,
      chapterId,
      null,
    );
    return {
      localId: checked.localId,
      number: checked.number,
      stemEn: checked.stemEn,
      optionsEn: checked.optionsEn,
      correctOptionIndex: checked.correctOptionIndex,
      bucket: checked.bucket,
      confidence: Math.round(Math.min(checked.confidence, draft.confidence || checked.confidence)),
      reasons: checked.reasons.length ? checked.reasons : draft.extractorReasons,
      duplicateQuestionId: checked.duplicateMatch?.id ?? null,
      reviewStatus: "pending" as const,
      rejectReason: null,
      source,
    };
  });
}

async function ocrImagePages(
  provider: OcrAiProvider,
  input: { jobId: string; fileId: string; subjectHint: string | null },
  pages: Array<{ pageNumber: number; bytes: Uint8Array; mimeType: "image/png" | "image/jpeg" | "image/webp" }>,
) {
  const extractedPages: ExtractedPage[] = [];
  const drafts: ExtractedMcqDraft[] = [];
  const draftPages: number[] = [];
  for (const page of pages) {
    const result = await provider.extractPage({
      jobId: input.jobId,
      fileId: input.fileId,
      pageNumber: page.pageNumber,
      imageBytes: page.bytes,
      mimeType: page.mimeType,
      language: "en",
      questionType: "mcq",
      subjectHint: input.subjectHint ?? undefined,
      timeoutMs: 60_000,
    });
    extractedPages.push({
      pageNumber: page.pageNumber,
      status: result.drafts.length ? "ready" : result.rawText.trim() ? "ready" : NO_TEXT_LAYER_STATUS,
      textChars: result.rawText.length,
      classification: result.pageClassification,
      error: result.drafts.length || result.rawText.trim() ? null : SCANNED_PDF_MESSAGE,
      pageText: result.rawText,
    });
    for (const draft of result.drafts) {
      drafts.push(draft);
      draftPages.push(page.pageNumber);
    }
  }
  return { extractedPages, drafts, draftPages };
}

export async function extractImportFile(input: {
  bytes: Buffer;
  fileName: string;
  mimeType: string;
  subjectSlug: string | null;
  chapterId: string;
  existing: BankDuplicateRow[];
  jobId: string;
  fileId: string;
}): Promise<{
  drafts: ExtractedDraft[];
  status: string;
  error: string | null;
  pageCount: number;
  pages: ExtractedPage[];
  extractedText: string;
  sheet: ExtractedSheet | null;
}> {
  const name = input.fileName.toLowerCase();
  const mime = input.mimeType.toLowerCase();

  if (name.endsWith(".docx") || mime.includes("wordprocessingml")) {
    let text = "";
    try {
      text = (await mammoth.extractRawText({ buffer: input.bytes })).value;
    } catch {
      return {
        drafts: [],
        status: "failed",
        error: "This Word file could not be read. Upload a valid .docx file.",
        pageCount: 0,
        pages: [],
        extractedText: "",
        sheet: null,
      };
    }
    if (!text.trim()) {
      return {
        drafts: [],
        status: "failed",
        error: "This Word file is empty. Upload a .docx that contains questions.",
        pageCount: 0,
        pages: [],
        extractedText: "",
        sheet: null,
      };
    }
    const paragraphs = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
    const drafts = fromParsed(parseMcqText(text), input.existing, input.chapterId, (row) => {
      const paragraph = paragraphForStem(row.stemEn, paragraphs);
      return {
        format: "docx",
        paragraph,
        heading: headingBefore(paragraphs, paragraph),
        snippet: paragraphs.slice(Math.max(0, paragraph - 1), paragraph + 4).join("\n"),
      };
    });
    return {
      drafts,
      status: "ready",
      error: null,
      pageCount: 1,
      pages: pagesFromTexts([text], "ready", null),
      extractedText: text,
      sheet: null,
    };
  }

  if (name.endsWith(".csv") || mime.includes("csv") || name.endsWith(".xlsx") || name.endsWith(".xls") || mime.includes("spreadsheet") || mime.includes("excel")) {
    const csv = name.endsWith(".csv") || mime.includes("csv");
    const workbook = csv ? XLSX.read(input.bytes.toString("utf8"), { type: "string" }) : XLSX.read(input.bytes, { type: "buffer" });
    const sheetName = workbook.SheetNames[0] ?? (csv ? input.fileName : "Sheet1");
    const parsed = sheetMatrix(workbook.Sheets[sheetName] ?? workbook.Sheets[workbook.SheetNames[0] ?? ""]);
    const format = csv ? "csv" : "xlsx";
    const drafts = fromParsed(parseMcqText(sheetRowsToText(parsed.records)), input.existing, input.chapterId, (row, index) => ({
      format,
      sheet: sheetName,
      row: index + 2,
      cells: parsed.rows[index] ?? [],
    }));
    return {
      drafts,
      status: "ready",
      error: null,
      pageCount: 1,
      pages: pagesFromTexts([parsed.rows.map((row) => row.join("\t")).join("\n")], "ready", null),
      extractedText: sheetRowsToText(parsed.records),
      sheet: { name: sheetName, headers: parsed.headers, rows: parsed.rows },
    };
  }

  if (name.endsWith(".pdf") || mime.includes("pdf")) {
    try {
      detectPdf(input.bytes, input.fileName);
    } catch (err) {
      if (isScannedPdfError(err)) {
        const provider = await resolveReadyOcrProvider();
        if (provider) {
          try {
            const rasterPages = rasterizePdfPages(input.bytes);
            const ocr = await ocrImagePages(
              provider,
              { jobId: input.jobId, fileId: input.fileId, subjectHint: input.subjectSlug },
              rasterPages.map((page) => ({ pageNumber: page.pageNumber, bytes: page.png, mimeType: "image/png" as const })),
            );
            const pageTexts = ocr.extractedPages.map((page) => page.pageText);
            const drafts = fromOcrDrafts(ocr.drafts, input.existing, input.chapterId, (draft, index) => {
              const page = ocr.draftPages[index] ?? 1;
              return {
                format: "scan",
                page,
                pageText: pageTexts[page - 1] ?? "",
                snippet: draft.stemEn,
                bboxNorm: draft.bboxNorm,
              };
            });
            if (drafts.length || pageTexts.some((text) => text.trim())) {
              return {
                drafts,
                status: "ready",
                error: null,
                pageCount: ocr.extractedPages.length,
                pages: ocr.extractedPages.map((page) => ({ ...page, status: "ready", error: null })),
                extractedText: pageTexts.join("\n\n"),
                sheet: null,
              };
            }
          } catch {
            // Fall through to the existing no-text-layer path when OCR cannot run.
          }
        }
        let pageCount = 1;
        try {
          const { PDFDocument } = await import("pdf-lib");
          pageCount = Math.max(1, (await PDFDocument.load(input.bytes, { ignoreEncryption: true })).getPageCount());
        } catch {
          pageCount = 1;
        }
        return {
          drafts: [],
          status: NO_TEXT_LAYER_STATUS,
          error: SCANNED_PDF_MESSAGE,
          pageCount,
          pages: Array.from({ length: pageCount }, (_, index) => ({
            pageNumber: index + 1,
            status: NO_TEXT_LAYER_STATUS,
            textChars: 0,
            classification: NO_TEXT_LAYER_STATUS,
            error: SCANNED_PDF_MESSAGE,
            pageText: "",
          })),
          extractedText: "",
          sheet: null,
        };
      }
      if (isPdfReaderMissingError(err)) {
        return {
          drafts: [],
          status: "failed",
          error: PDF_READER_MISSING_MESSAGE,
          pageCount: 0,
          pages: [],
          extractedText: "",
          sheet: null,
        };
      }
      throw err;
    }
    const extracted = await extractPdfPlainText(input.bytes);
    const pageTexts = extracted.pageTexts?.length ? extracted.pageTexts : [extracted.text];
    const drafts = fromParsed(parseMcqText(extracted.text), input.existing, input.chapterId, (row) => {
      const page = pageForStem(row.stemEn, extracted.pageTexts, 1);
      return {
        format: "pdf",
        page,
        pageText: pageTexts[page - 1] ?? extracted.text,
        snippet: row.stemEn,
      };
    });
    return {
      drafts,
      status: "ready",
      error: null,
      pageCount: extracted.pageCount,
      pages: pagesFromTexts(pageTexts, "ready", null),
      extractedText: extracted.text,
      sheet: null,
    };
  }

  if (mime.startsWith("image/") || /\.(png|jpe?g|webp)$/.test(name)) {
    const provider = await resolveReadyOcrProvider();
    if (provider) {
      try {
        const mimeType = imageMime(input.fileName, input.mimeType);
        const ocr = await ocrImagePages(
          provider,
          { jobId: input.jobId, fileId: input.fileId, subjectHint: input.subjectSlug },
          [{ pageNumber: 1, bytes: input.bytes, mimeType }],
        );
        const pageText = ocr.extractedPages[0]?.pageText ?? "";
        const drafts = fromOcrDrafts(ocr.drafts, input.existing, input.chapterId, (draft) => ({
          format: "photo",
          page: 1,
          pageText,
          snippet: draft.stemEn,
          bboxNorm: draft.bboxNorm,
        }));
        if (drafts.length || pageText.trim()) {
          return {
            drafts,
            status: "ready",
            error: null,
            pageCount: 1,
            pages: ocr.extractedPages.map((page) => ({ ...page, status: "ready", error: null })),
            extractedText: pageText,
            sheet: null,
          };
        }
      } catch {
        // Fall through to the existing unreadable-image path when OCR cannot run.
      }
    }
    return {
      drafts: [],
      status: NO_TEXT_LAYER_STATUS,
      error: IMAGE_UNREADABLE,
      pageCount: 1,
      pages: pagesFromTexts([""], NO_TEXT_LAYER_STATUS, IMAGE_UNREADABLE),
      extractedText: "",
      sheet: null,
    };
  }

  return {
    drafts: [],
    status: "failed",
    error: "Upload a PDF, DOCX, XLSX, CSV, JPG, PNG, or WebP file.",
    pageCount: 0,
    pages: [],
    extractedText: "",
    sheet: null,
  };
}
