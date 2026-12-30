import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFString,
} from "pdf-lib";
import { buildPaperSet, type PaperSetLabel } from "@/lib/paper-sets";
import {
  emptyOptions,
  validatePdfMcqRow,
  type PdfMcqDifficulty,
  type PdfMcqRow,
} from "@/lib/pdf-mcq";
import type { PaperDTO, QuestionDTO } from "@/lib/types";

export const MIQYAS_MCQ_ATTACHMENT = "miqyas-mcqs.json";

const FORBIDDEN_PAPER_KEYS = [
  "correctOptionIndex",
  "answerKeyEn",
  "answerKeyUr",
  "answerKeyAr",
  "answer",
  "answers",
];

export type MiqyasPaperQuestion = {
  number: number;
  stemEn: string;
  stemUr: string;
  optionsEn: [string, string, string, string];
  optionsUr: [string, string, string, string];
  marks: number;
  difficulty: PdfMcqDifficulty;
  smartSyllabus: string;
};

export type MiqyasPaperPayload = {
  version: 1;
  mode: "paper";
  questions: MiqyasPaperQuestion[];
};

export type MiqyasKeyPayload = {
  version: 1;
  mode: "key";
  answers: { number: number; letter: string }[];
};

export type MiqyasPdfPayload = MiqyasPaperPayload | MiqyasKeyPayload;

function fourOptions(values: string[] | null | undefined): [string, string, string, string] {
  const next = emptyOptions();
  (values ?? []).slice(0, 4).forEach((value, index) => {
    next[index] = value ?? "";
  });
  return next;
}

function difficultyOf(value: string | null | undefined): PdfMcqDifficulty {
  return value === "easy" || value === "hard" ? value : "medium";
}

function setQuestions(paper: PaperDTO, setLabel: PaperSetLabel) {
  return buildPaperSet(paper.questions ?? [], setLabel, paper.id);
}

function mcqQuestions(questions: QuestionDTO[]) {
  return questions.filter((question) => question.questionType === "mcq");
}

export function buildMiqyasPdfPayload(
  paper: PaperDTO,
  mode: "paper" | "key",
  setLabel: PaperSetLabel,
  smartSyllabus = "ptb-alp-2026",
): MiqyasPdfPayload {
  const ordered = setQuestions(paper, setLabel);
  const mcqs = mcqQuestions(ordered);
  if (mode === "key") {
    return {
      version: 1,
      mode: "key",
      answers: mcqs.flatMap((question, index) => {
        const correct = question.correctOptionIndex;
        if (correct !== 0 && correct !== 1 && correct !== 2 && correct !== 3) return [];
        return [{ number: index + 1, letter: String.fromCharCode(65 + correct) }];
      }),
    };
  }

  const payload: MiqyasPaperPayload = {
    version: 1,
    mode: "paper",
    questions: mcqs.map((question, index) => ({
      number: index + 1,
      stemEn: question.stemEn ?? "",
      stemUr: question.stemUr ?? "",
      optionsEn: fourOptions(question.optionsEn),
      optionsUr: fourOptions(question.optionsUr),
      marks: Math.max(1, Math.round(question.marks || 1)),
      difficulty: difficultyOf(question.difficulty),
      smartSyllabus,
    })),
  };
  assertPaperPayloadSafe(payload);
  return payload;
}

export function assertPaperPayloadSafe(payload: MiqyasPaperPayload) {
  const serialized = JSON.stringify(payload);
  for (const key of FORBIDDEN_PAPER_KEYS) {
    if (serialized.includes(`"${key}"`)) {
      throw new Error(`Question paper payload must not include ${key}.`);
    }
  }
}

function attachmentName(value: unknown) {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText();
  return "";
}

function embeddedFileBytes(dict: PDFDict) {
  const embedded = dict.lookup(PDFName.of("EF"));
  if (!(embedded instanceof PDFDict)) return null;
  const stream = embedded.lookup(PDFName.of("F")) ?? embedded.lookup(PDFName.of("UF"));
  if (!(stream instanceof PDFRawStream)) return null;
  return decodePDFRawStream(stream).decode();
}

export async function embedMiqyasPdfPayload(pdfBytes: Uint8Array, payload: MiqyasPdfPayload) {
  if (payload.mode === "paper") assertPaperPayloadSafe(payload);
  const pdf = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const json = new TextEncoder().encode(JSON.stringify(payload));
  await pdf.attach(json, MIQYAS_MCQ_ATTACHMENT, {
    mimeType: "application/json",
    description: "Miqyas logical MCQ payload",
    creationDate: new Date("2026-01-01T00:00:00.000Z"),
    modificationDate: new Date("2026-01-01T00:00:00.000Z"),
  });
  return pdf.save({ updateFieldAppearances: false });
}

export async function readMiqyasPdfPayload(pdfBytes: Uint8Array): Promise<MiqyasPdfPayload | null> {
  try {
    const pdf = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
    const names = pdf.catalog.lookup(PDFName.of("Names"));
    if (!(names instanceof PDFDict)) return null;
    const embedded = names.lookup(PDFName.of("EmbeddedFiles"));
    if (!(embedded instanceof PDFDict)) return null;
    const entries = embedded.lookup(PDFName.of("Names"));
    if (!(entries instanceof PDFArray)) return null;
    for (let index = 0; index < entries.size(); index += 2) {
      const name = attachmentName(entries.lookup(index));
      if (name !== MIQYAS_MCQ_ATTACHMENT) continue;
      const spec = entries.lookup(index + 1);
      if (!(spec instanceof PDFDict)) return null;
      const bytes = embeddedFileBytes(spec);
      if (!bytes) return null;
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as MiqyasPdfPayload;
      if (parsed?.version !== 1) return null;
      if (parsed.mode === "paper" && Array.isArray(parsed.questions)) return parsed;
      if (parsed.mode === "key" && Array.isArray(parsed.answers)) return parsed;
      return null;
    }
    return null;
  } catch {
    return null;
  }
}

export function rowsFromMiqyasPaperPayload(payload: MiqyasPaperPayload, smartSyllabus: string): PdfMcqRow[] {
  assertPaperPayloadSafe(payload);
  return payload.questions.map((question, index) => {
    const number = Number.isInteger(question.number) && question.number > 0 ? question.number : index + 1;
    const row: PdfMcqRow = {
      localId: `pdf-${number}-${index + 1}`,
      stemEn: question.stemEn ?? "",
      stemUr: question.stemUr ?? "",
      optionsEn: fourOptions(question.optionsEn),
      optionsUr: fourOptions(question.optionsUr),
      correctOptionIndex: null,
      difficulty: difficultyOf(question.difficulty),
      marks: Number.isInteger(question.marks) && question.marks > 0 ? question.marks : 1,
      smartSyllabus: question.smartSyllabus?.trim() || smartSyllabus,
      needsReview: true,
      reviewReasons: [`Question ${number}: answer key was missing or ambiguous.`],
      duplicateMatch: null,
      duplicateAction: "skip",
    };
    const errors = validatePdfMcqRow(row);
    const reasons = Object.entries(errors)
      .filter(([field]) => field !== "correctOptionIndex")
      .map(([, message]) => message)
      .filter((message): message is string => Boolean(message));
    return {
      ...row,
      reviewReasons: [...row.reviewReasons, ...reasons],
      needsReview: true,
    };
  });
}

export function answerKeyTextFromPayload(payload: MiqyasKeyPayload) {
  return payload.answers
    .filter((answer) => Number.isInteger(answer.number) && /^[A-D]$/.test(answer.letter))
    .map((answer) => `${answer.number} ${answer.letter}`)
    .join("\n");
}

export async function stampMiqyasPaperPdf(
  pdfBytes: Buffer,
  paper: PaperDTO,
  mode: "paper" | "key",
  setLabel: PaperSetLabel,
) {
  const payload = buildMiqyasPdfPayload(paper, mode, setLabel);
  const stamped = await embedMiqyasPdfPayload(new Uint8Array(pdfBytes), payload);
  return Buffer.from(stamped);
}
