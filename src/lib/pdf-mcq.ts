export const PDF_MCQ_MAX_BYTES = 20 * 1024 * 1024;
export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export type PdfMcqDifficulty = "easy" | "medium" | "hard";
export type DuplicateAction = "skip" | "update";

export type DuplicateMatch = {
  id: string;
  stemEn: string;
  chapterId: string;
};

export type PdfMcqRow = {
  localId: string;
  stemEn: string;
  stemUr: string;
  optionsEn: [string, string, string, string];
  optionsUr: [string, string, string, string];
  correctOptionIndex: number | null;
  difficulty: PdfMcqDifficulty;
  marks: number;
  smartSyllabus: string;
  needsReview: boolean;
  reviewReasons: string[];
  duplicateMatch: DuplicateMatch | null;
  duplicateAction: DuplicateAction;
};

export type PdfMcqFieldErrors = Partial<
  Record<
    | "stemEn"
    | "stemUr"
    | "optionsEn"
    | "optionsUr"
    | "correctOptionIndex"
    | "difficulty"
    | "marks"
    | "smartSyllabus"
    | "row",
    string
  >
>;

const INVISIBLE = /[\u200B\uFEFF]/;

export function stripInvisible(value: string) {
  return value.replace(/[\u200B\uFEFF]/g, "");
}

export function hasInvisible(value: string) {
  return INVISIBLE.test(value);
}

export function cleanPdfText(value: string) {
  return stripInvisible(value).normalize("NFKC").replace(/\u00a0/g, " ");
}

export function normalizeStem(value: string) {
  return cleanPdfText(value).replace(/\s+/g, " ").trim().toLowerCase();
}

export function emptyOptions(): [string, string, string, string] {
  return ["", "", "", ""];
}

export function blankPdfMcqRow(localId: string, smartSyllabus = "ptb-alp-2026"): PdfMcqRow {
  return {
    localId,
    stemEn: "",
    stemUr: "",
    optionsEn: emptyOptions(),
    optionsUr: emptyOptions(),
    correctOptionIndex: null,
    difficulty: "medium",
    marks: 1,
    smartSyllabus,
    needsReview: true,
    reviewReasons: ["Row was added manually and still needs a full MCQ."],
    duplicateMatch: null,
    duplicateAction: "skip",
  };
}

function optionKeyEn(value: string) {
  return cleanPdfText(value).trim().toLowerCase();
}

function optionKeyUr(value: string) {
  return cleanPdfText(value).trim();
}

export function validatePdfMcqRow(row: {
  stemEn?: unknown;
  stemUr?: unknown;
  optionsEn?: unknown;
  optionsUr?: unknown;
  correctOptionIndex?: unknown;
  difficulty?: unknown;
  marks?: unknown;
  smartSyllabus?: unknown;
}): PdfMcqFieldErrors {
  const errors: PdfMcqFieldErrors = {};
  const stemEn = typeof row.stemEn === "string" ? row.stemEn : "";
  const stemUr = typeof row.stemUr === "string" ? row.stemUr : "";
  const optionsEn = Array.isArray(row.optionsEn) ? row.optionsEn.map((item) => String(item ?? "")) : [];
  const optionsUr = Array.isArray(row.optionsUr) ? row.optionsUr.map((item) => String(item ?? "")) : [];

  if (!stemEn.trim()) errors.stemEn = "English stem is required.";
  if (!stemUr.trim()) errors.stemUr = "Urdu stem is required.";
  if (hasInvisible(stemEn) || hasInvisible(stemUr)) {
    errors.row = "Remove zero-width characters from the stems.";
  }

  if (optionsEn.length !== 4 || optionsEn.some((item) => !item.trim())) {
    errors.optionsEn = "Enter exactly four non-empty English options (A–D).";
  }
  if (optionsUr.length !== 4 || optionsUr.some((item) => !item.trim())) {
    errors.optionsUr = "Enter exactly four non-empty Urdu options (A–D).";
  }
  if ([...optionsEn, ...optionsUr].some((item) => hasInvisible(item))) {
    errors.row = "Remove zero-width characters from the options.";
  }

  const enKeys = optionsEn.map(optionKeyEn).filter(Boolean);
  if (enKeys.length === 4 && new Set(enKeys).size !== 4) {
    errors.optionsEn = "English options must be unique within the MCQ.";
  }
  const urKeys = optionsUr.map(optionKeyUr).filter(Boolean);
  if (urKeys.length === 4 && new Set(urKeys).size !== 4) {
    errors.optionsUr = "Urdu options must be unique within the MCQ.";
  }

  const index = row.correctOptionIndex;
  if (index !== 0 && index !== 1 && index !== 2 && index !== 3) {
    errors.correctOptionIndex = "Choose the correct option A, B, C, or D.";
  }

  if (row.difficulty !== "easy" && row.difficulty !== "medium" && row.difficulty !== "hard") {
    errors.difficulty = "Difficulty must be easy, medium, or hard.";
  }
  const marks = Number(row.marks);
  if (!Number.isInteger(marks) || marks < 1) {
    errors.marks = "Marks must be a whole number of at least 1.";
  }
  if (typeof row.smartSyllabus !== "string" || !row.smartSyllabus.trim()) {
    errors.smartSyllabus = "Smart Syllabus tag is required.";
  } else if (hasInvisible(row.smartSyllabus)) {
    errors.smartSyllabus = "Remove zero-width characters from the Smart Syllabus tag.";
  }

  return errors;
}

export function rowIsInvalid(errors: PdfMcqFieldErrors) {
  return Object.keys(errors).length > 0;
}

function isArabic(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

function isLatin(text: string) {
  return /[A-Za-z]/.test(text);
}

function letterIndex(letter: string) {
  const upper = letter.toUpperCase();
  if (upper === "A") return 0;
  if (upper === "B") return 1;
  if (upper === "C") return 2;
  if (upper === "D") return 3;
  return null;
}

type OptionHit = { index: number; text: string; arabic: boolean };

function parseOptionLine(line: string): OptionHit | null {
  const match = line.match(/^\s*\(?([A-Da-d])\)?\s*[).:\-]\s*(.+?)\s*$/);
  if (!match) return null;
  const index = letterIndex(match[1]);
  if (index === null) return null;
  return { index, text: match[2].trim(), arabic: isArabic(match[2]) };
}

function parseBareLetter(line: string) {
  const match = line.match(/^\s*([A-Da-d])\s*$/);
  return match ? letterIndex(match[1]) : null;
}

function questionStart(line: string): { number: number; rest: string } | null {
  const numbered = line.match(/^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[).:\-]\s+(.+)$/i);
  if (numbered) return { number: Number(numbered[1]), rest: numbered[2].trim() };
  const labeled = line.match(/^\s*Question\s*No\.?\s*(\d{1,3})\s*$/i);
  if (labeled) return { number: Number(labeled[1]), rest: "" };
  return null;
}

function answerLetter(line: string) {
  const match = line.match(/^\s*(?:Answer|Correct(?:\s*option)?|Key)\s*[:\-]?\s*([A-Da-d])\s*$/i);
  return match ? letterIndex(match[1]) : null;
}

export function parseMcqText(rawText: string, smartSyllabus = "ptb-alp-2026"): PdfMcqRow[] {
  const text = cleanPdfText(rawText).replace(/\r/g, "");
  const lines = text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);

  const answerKey = new Map<number, number>();
  let inKey = false;
  for (const line of lines) {
    if (/^answer\s*key\b/i.test(line)) {
      inKey = true;
      continue;
    }
    const pair = line.match(/^(\d{1,3})\s+([A-Da-d])$/);
    if (pair && (inKey || Number(pair[1]) <= 200)) {
      const index = letterIndex(pair[2]);
      if (index !== null) answerKey.set(Number(pair[1]), index);
    }
  }

  const blocks: { number: number; lines: string[] }[] = [];
  let current: { number: number; lines: string[] } | null = null;
  for (const line of lines) {
    if (/^answer\s*key\b/i.test(line)) break;
    if (/^\d{1,3}\s+[A-Da-d]$/.test(line) && answerKey.size > 0) continue;
    const start = questionStart(line);
    if (start) {
      if (current) blocks.push(current);
      current = { number: start.number, lines: start.rest ? [start.rest] : [] };
      continue;
    }
    if (current) current.lines.push(line);
  }
  if (current) blocks.push(current);

  const parsed = blocks.map((block, blockIndex) => {
    const reasons: string[] = [];
    const optionsEn = emptyOptions();
    const optionsUr = emptyOptions();
    const stemEnParts: string[] = [];
    const stemUrParts: string[] = [];
    let correct: number | null = answerKey.get(block.number) ?? null;
    let pendingLetter: number | null = null;
    let sawEnglishOption = false;

    const assignOption = (index: number, value: string, arabic: boolean) => {
      const target = arabic ? optionsUr : optionsEn;
      if (target[index]) {
        reasons.push(`Question ${block.number}: option ${OPTION_LETTERS[index]} appeared more than once.`);
        return;
      }
      target[index] = value;
      if (!arabic) sawEnglishOption = true;
    };

    for (const line of block.lines) {
      const answered = answerLetter(line);
      if (answered !== null) {
        if (correct !== null && correct !== answered) {
          reasons.push(`Question ${block.number}: answer key lines disagree.`);
          correct = null;
        } else {
          correct = answered;
        }
        pendingLetter = null;
        continue;
      }

      const option = parseOptionLine(line);
      if (option) {
        assignOption(option.index, option.text, option.arabic || (sawEnglishOption && isArabic(line)));
        pendingLetter = null;
        continue;
      }

      const bare = parseBareLetter(line);
      if (bare !== null) {
        pendingLetter = bare;
        continue;
      }
      if (pendingLetter !== null) {
        assignOption(pendingLetter, line, isArabic(line));
        pendingLetter = null;
        continue;
      }

      if (isArabic(line) && !isLatin(line)) stemUrParts.push(line);
      else if (!sawEnglishOption) stemEnParts.push(line);
      else if (isArabic(line)) stemUrParts.push(line);
      else stemEnParts.push(line);
    }

    const stemEn = stemEnParts.join(" ").replace(/\s+/g, " ").trim();
    const stemUr = stemUrParts.join(" ").replace(/\s+/g, " ").trim();
    if (!stemEn) reasons.push(`Question ${block.number}: English stem did not match a clean pattern.`);
    if (!stemUr) reasons.push(`Question ${block.number}: Urdu stem did not match a clean pattern.`);
    if (optionsEn.some((item) => !item)) {
      reasons.push(`Question ${block.number}: English options A–D were incomplete.`);
    }
    if (optionsUr.some((item) => !item)) {
      reasons.push(`Question ${block.number}: Urdu options A–D were incomplete.`);
    }
    if (correct === null) {
      reasons.push(`Question ${block.number}: answer key was missing or ambiguous.`);
    }

    return {
      localId: `pdf-${block.number}-${blockIndex + 1}`,
      stemEn,
      stemUr,
      optionsEn,
      optionsUr,
      correctOptionIndex: correct,
      difficulty: "medium" as const,
      marks: 1,
      smartSyllabus,
      needsReview: reasons.length > 0,
      reviewReasons: reasons,
      duplicateMatch: null,
      duplicateAction: "skip" as const,
    };
  });

  const keyNumbers = [...answerKey.keys()].sort((a, b) => a - b);
  const unclean =
    keyNumbers.length >= 2 &&
    (parsed.length !== keyNumbers.length || parsed.some((row) => row.stemEn.length > 400));
  if (!unclean) return parsed;

  // The page did not split into one clean MCQ per answer-key number.
  // Leave stems and options blank instead of joining unrelated lines into a guessed question.
  return keyNumbers.map((number, index) => ({
    localId: `pdf-${number}-${index + 1}`,
    stemEn: "",
    stemUr: "",
    optionsEn: emptyOptions(),
    optionsUr: emptyOptions(),
    correctOptionIndex: answerKey.get(number) ?? null,
    difficulty: "medium" as const,
    marks: 1,
    smartSyllabus,
    needsReview: true,
    reviewReasons: [
      `Question ${number}: the PDF layout did not match a clean MCQ pattern, so the stem and options were left blank.`,
    ],
    duplicateMatch: null,
    duplicateAction: "skip" as const,
  }));
}

export function validatePdfUpload(file: { name: string; type: string; size: number }, bytes: Uint8Array) {
  const name = file.name.toLowerCase();
  if (!name.endsWith(".pdf")) return "Only .pdf files are accepted.";
  if (file.type && file.type !== "application/pdf" && file.type !== "application/x-pdf") {
    return "The file MIME type must be application/pdf.";
  }
  if (file.size <= 0 || bytes.byteLength <= 0) return "The PDF file is empty.";
  if (file.size > PDF_MCQ_MAX_BYTES || bytes.byteLength > PDF_MCQ_MAX_BYTES) {
    return "The PDF file exceeds the 20 MB limit.";
  }
  const header = String.fromCharCode(...bytes.subarray(0, 5));
  if (header !== "%PDF-") return "The file is not a valid PDF. The %PDF- header is missing.";
  return null;
}
