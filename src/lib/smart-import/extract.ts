import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { evaluateQuestion } from "@/lib/ingest/parse";
import { parseMcqText } from "@/lib/pdf-mcq";
import { extractPdfPlainText } from "@/lib/pdf-mcq-extract";
import { detectPdf } from "@/lib/ingest/detect";
import { isScannedPdfError } from "@/lib/ingest/scanned";
import type { BankDuplicateRow } from "@/lib/ingest-source-tag";
import { isArabicScript } from "@/lib/smart-import/stem-hash";
import { pendingOcrProvider, NO_TEXT_LAYER_STATUS } from "@/lib/smart-import/provider";
import { SCANNED_PDF_MESSAGE } from "@/lib/ingest/scanned";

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
};

const URDU_REASON = "Urdu questions are not supported in Smart Import v1. Import English MCQs only.";

function rejectUrdu(stem: string, options: string[]) {
  return isArabicScript(stem) || options.some((option) => isArabicScript(option));
}

function fromParsed(
  rows: ReturnType<typeof parseMcqText>,
  existing: BankDuplicateRow[],
  chapterId: string,
): ExtractedDraft[] {
  return rows.map((row, index) => {
    const number = Number(row.localId.match(/(\d+)/)?.[1] ?? index + 1);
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
        page: 1,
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
    };
  });
}

function sheetRowsToText(rows: Record<string, unknown>[]) {
  return rows
    .map((row, index) => {
      const stem = String(row.question ?? row.stem ?? row.Question ?? row.Stem ?? "").trim();
      const options = ["A", "B", "C", "D"].map((letter) =>
        String(row[letter] ?? row[letter.toLowerCase()] ?? row[`option${letter}`] ?? "").trim(),
      );
      const answer = String(row.answer ?? row.Answer ?? row.key ?? "").trim();
      return `${index + 1}. ${stem}\nA. ${options[0]}\nB. ${options[1]}\nC. ${options[2]}\nD. ${options[3]}\nAnswer: ${answer}`;
    })
    .join("\n\n");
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
}): Promise<{ drafts: ExtractedDraft[]; status: string; error: string | null; pageCount: number }> {
  const name = input.fileName.toLowerCase();
  const mime = input.mimeType.toLowerCase();

  if (name.endsWith(".docx") || mime.includes("wordprocessingml")) {
    const text = (await mammoth.extractRawText({ buffer: input.bytes })).value;
    return { drafts: fromParsed(parseMcqText(text), input.existing, input.chapterId), status: "ready", error: null, pageCount: 1 };
  }

  if (name.endsWith(".csv") || mime.includes("csv")) {
    const workbook = XLSX.read(input.bytes.toString("utf8"), { type: "string" });
    const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
    const rows = sheet ? (XLSX.utils.sheet_to_json(sheet) as Record<string, unknown>[]) : [];
    return {
      drafts: fromParsed(parseMcqText(sheetRowsToText(rows)), input.existing, input.chapterId),
      status: "ready",
      error: null,
      pageCount: 1,
    };
  }

  if (name.endsWith(".xlsx") || name.endsWith(".xls") || mime.includes("spreadsheet") || mime.includes("excel")) {
    const workbook = XLSX.read(input.bytes, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0] ?? ""];
    const rows = sheet ? (XLSX.utils.sheet_to_json(sheet) as Record<string, unknown>[]) : [];
    return {
      drafts: fromParsed(parseMcqText(sheetRowsToText(rows)), input.existing, input.chapterId),
      status: "ready",
      error: null,
      pageCount: 1,
    };
  }

  if (name.endsWith(".pdf") || mime.includes("pdf")) {
    try {
      detectPdf(input.bytes, input.fileName);
    } catch (err) {
      if (isScannedPdfError(err)) {
        await pendingOcrProvider.extractPage({
          jobId: input.jobId,
          fileId: input.fileId,
          pageNumber: 1,
          imageBytes: input.bytes,
          mimeType: "image/png",
          language: "en",
          questionType: "mcq",
          timeoutMs: 25_000,
        });
        return { drafts: [], status: NO_TEXT_LAYER_STATUS, error: SCANNED_PDF_MESSAGE, pageCount: 1 };
      }
      throw err;
    }
    const extracted = await extractPdfPlainText(input.bytes);
    return {
      drafts: fromParsed(parseMcqText(extracted.text), input.existing, input.chapterId),
      status: "ready",
      error: null,
      pageCount: extracted.pageCount,
    };
  }

  if (mime.startsWith("image/") || /\.(png|jpe?g|webp)$/.test(name)) {
    await pendingOcrProvider.extractPage({
      jobId: input.jobId,
      fileId: input.fileId,
      pageNumber: 1,
      imageBytes: input.bytes,
      mimeType: mime.includes("jpeg") || name.endsWith(".jpg") || name.endsWith(".jpeg") ? "image/jpeg" : "image/png",
      language: "en",
      questionType: "mcq",
      timeoutMs: 25_000,
    });
    return { drafts: [], status: NO_TEXT_LAYER_STATUS, error: SCANNED_PDF_MESSAGE, pageCount: 1 };
  }

  return { drafts: [], status: "failed", error: "Upload a DOCX, Excel, CSV, or digital PDF.", pageCount: 0 };
}
