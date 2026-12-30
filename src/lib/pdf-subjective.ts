import {
  cleanPdfText,
  hasInvisible,
  stripInvisible,
  type DuplicateAction,
  type DuplicateMatch,
  type PdfExtractLine,
  type PdfMcqDifficulty,
} from "@/lib/pdf-mcq";

export type SubjectiveQuestionType = "short" | "long";

export type PdfSubjectiveRow = {
  localId: string;
  stemEn: string;
  stemUr: string;
  answerKeyEn: string;
  answerKeyUr: string;
  difficulty: PdfMcqDifficulty;
  marks: number;
  smartSyllabus: string;
  needsReview: boolean;
  reviewReasons: string[];
  duplicateMatch: DuplicateMatch | null;
  duplicateAction: DuplicateAction;
};

export type PdfSubjectiveFieldErrors = Partial<
  Record<"stemEn" | "stemUr" | "answerKeyEn" | "answerKeyUr" | "difficulty" | "marks" | "smartSyllabus" | "row", string>
>;

export function defaultSubjectiveMarks(questionType: SubjectiveQuestionType) {
  return questionType === "long" ? 5 : 2;
}

export function blankPdfSubjectiveRow(
  localId: string,
  questionType: SubjectiveQuestionType,
  smartSyllabus = "ptb-alp-2026",
): PdfSubjectiveRow {
  return {
    localId,
    stemEn: "",
    stemUr: "",
    answerKeyEn: "",
    answerKeyUr: "",
    difficulty: "medium",
    marks: defaultSubjectiveMarks(questionType),
    smartSyllabus,
    needsReview: true,
    reviewReasons: ["Row was added manually and still needs a stem."],
    duplicateMatch: null,
    duplicateAction: "skip",
  };
}

function isArabic(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

function isLatin(text: string) {
  return /[A-Za-z]/.test(text);
}

function isOmrLine(line: string) {
  const compact = line.replace(/\s+/g, " ").trim();
  if (/\b(omr|bubble sheet|shade the correct circle|answer sheet)\b/i.test(compact)) return true;
  if (/^\d+\s*[.)]?\s*A\s*B\s*C\s*D\b/i.test(compact)) return true;
  return false;
}

function isHeaderOrFooter(line: string) {
  const compact = line.replace(/\s+/g, " ").trim();
  if (!compact) return true;
  if (/^(miqyas demo academy|lahore, pakistan)$/i.test(compact)) return true;
  if (/^m\s*a\s*r\s*k\s*s\b/i.test(compact) || /^marks\b/i.test(compact)) return true;
  if (/^t\s*i\s*m\s*e\b/i.test(compact) || /^time\b/i.test(compact)) return true;
  if (/^name\b/i.test(compact) && /roll\s*no/i.test(compact)) return true;
  if (/^(name|roll no|section|student name)\b/i.test(compact)) return true;
  if (/^page\s+\d+/i.test(compact)) return true;
  if (/^\d{1,2}-\d{1,2}-\d{4}/.test(compact)) return true;
  return false;
}

function isSectionHeader(line: string) {
  return /^(?:section\s*[a-z0-9]+[:.\-]?|q(?:uestion)?\s*no\.?\s*\d+[:.\-]?|write short answers|short questions?|long questions?|attempt (?:any|the following)|تفصیلی|مختصر سوالات)/i.test(
    line.trim(),
  );
}

function questionStart(line: string, expected: number): { number: number; rest: string } | null {
  const numbered = line.match(/^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[).:\-]\s+(.+)$/i);
  if (numbered) {
    const rest = numbered[2].trim();
    if (isOmrLine(line)) return null;
    return { number: Number(numbered[1]), rest };
  }
  const urduNumbered = line.match(/^\s*(?:سوال\s*)?(\d{1,3})\s*[).:\-۔]\s*(.+)$/);
  if (urduNumbered && isArabic(urduNumbered[2] ?? "")) {
    return { number: Number(urduNumbered[1]), rest: (urduNumbered[2] ?? "").trim() };
  }
  const bareStem = line.match(/^\s*(\d{1,3})\s+(.+)$/);
  if (bareStem) {
    const number = Number(bareStem[1]);
    const rest = (bareStem[2] ?? "").trim();
    if (number < 1 || number > 200) return null;
    if (isOmrLine(line) || /^(marks?|min|biology)\b/i.test(rest)) return null;
    if (number === expected || (expected === 1 && number === 1)) return { number, rest };
  }
  return null;
}

function answerStart(line: string): { rest: string } | null {
  const match = line.match(/^\s*(?:Answer|Ans\.?|Key(?:\s*points)?|جواب|حل)\s*[:\-]\s*(.*)$/i);
  if (!match) return null;
  return { rest: (match[1] ?? "").trim() };
}

function looksLikeMcqOptions(line: string) {
  const hits = line.match(/\(?\s*[A-Da-d]\s*\)/g) ?? [];
  return hits.length >= 2;
}

function linesFromText(rawText: string): PdfExtractLine[] {
  return cleanPdfText(rawText)
    .replace(/\r/g, "")
    .split("\n")
    .map((text) => ({ text: text.replace(/[ \t]+/g, " ").trim(), y: 0, spans: [] }))
    .filter((line) => line.text);
}

export function validatePdfSubjectiveRow(row: {
  stemEn?: unknown;
  stemUr?: unknown;
  answerKeyEn?: unknown;
  answerKeyUr?: unknown;
  difficulty?: unknown;
  marks?: unknown;
  smartSyllabus?: unknown;
}): PdfSubjectiveFieldErrors {
  const errors: PdfSubjectiveFieldErrors = {};
  const stemEn = typeof row.stemEn === "string" ? row.stemEn : "";
  const stemUr = typeof row.stemUr === "string" ? row.stemUr : "";
  const answerKeyEn = typeof row.answerKeyEn === "string" ? row.answerKeyEn : "";
  const answerKeyUr = typeof row.answerKeyUr === "string" ? row.answerKeyUr : "";

  if (!stemEn.trim() && !stemUr.trim()) {
    errors.stemEn = "Enter an English stem, an Urdu stem, or both.";
  }
  if (hasInvisible(stemEn) || hasInvisible(stemUr) || hasInvisible(answerKeyEn) || hasInvisible(answerKeyUr)) {
    errors.row = "Remove zero-width characters from the stems or answers.";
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

export function subjectiveRowIsInvalid(errors: PdfSubjectiveFieldErrors) {
  return Object.keys(errors).length > 0;
}

export function parseSubjectiveLines(
  source: PdfExtractLine[],
  questionType: SubjectiveQuestionType,
  smartSyllabus = "ptb-alp-2026",
): PdfSubjectiveRow[] {
  const lines = source
    .map((line) => ({
      ...line,
      text: cleanPdfText(line.text).replace(/[ \t]+/g, " ").trim(),
    }))
    .filter((line) => line.text && !isOmrLine(line.text) && !isHeaderOrFooter(line.text));

  const blocks: { number: number; lines: string[] }[] = [];
  let current: { number: number; lines: string[] } | null = null;
  let expected = 1;

  for (const line of lines) {
    if (isOmrLine(line.text)) break;
    if (isSectionHeader(line.text) && !questionStart(line.text, expected)) continue;
    const start = questionStart(line.text, expected);
    if (start) {
      if (current) blocks.push(current);
      current = { number: start.number, lines: start.rest ? [start.rest] : [] };
      expected = start.number + 1;
      continue;
    }
    if (current) current.lines.push(line.text);
  }
  if (current) blocks.push(current);

  const defaultMarks = defaultSubjectiveMarks(questionType);

  return blocks.map((block, blockIndex) => {
    const reasons: string[] = [];
    const stemEnParts: string[] = [];
    const stemUrParts: string[] = [];
    const answerEnParts: string[] = [];
    const answerUrParts: string[] = [];
    let inAnswer = false;
    let sawMcq = false;

    if (blockIndex === 0 && block.number !== 1) {
      reasons.push(`Question numbering starts at ${block.number} instead of 1.`);
    }
    if (blockIndex > 0 && block.number !== (blocks[blockIndex - 1]?.number ?? 0) + 1) {
      reasons.push(`Question ${block.number}: numbering skipped or repeated.`);
    }

    for (const text of block.lines) {
      const answered = answerStart(text);
      if (answered) {
        inAnswer = true;
        if (answered.rest) {
          if (isArabic(answered.rest) && !isLatin(answered.rest)) answerUrParts.push(answered.rest);
          else answerEnParts.push(answered.rest);
        }
        continue;
      }
      if (looksLikeMcqOptions(text)) {
        sawMcq = true;
        continue;
      }
      const arabic = isArabic(text) && !isLatin(text);
      if (inAnswer) {
        if (arabic) answerUrParts.push(text);
        else answerEnParts.push(text);
      } else if (arabic) {
        stemUrParts.push(text);
      } else {
        stemEnParts.push(text);
      }
    }

    const stemEn = stemEnParts.join(" ").replace(/\s+/g, " ").trim();
    const stemUr = stemUrParts.join(" ").replace(/\s+/g, " ").trim();
    const answerKeyEn = answerEnParts.join(" ").replace(/\s+/g, " ").trim();
    const answerKeyUr = answerUrParts.join(" ").replace(/\s+/g, " ").trim();
    if (!stemEn && !stemUr) reasons.push(`Question ${block.number}: no stem matched a clean pattern.`);
    if (sawMcq) reasons.push(`Question ${block.number}: MCQ-style options were found. Confirm this is a ${questionType} question.`);
    if ((stemEn + stemUr).length < 8) reasons.push(`Question ${block.number}: stem is too short to accept without review.`);

    return {
      localId: `pdf-${block.number}-${blockIndex + 1}`,
      stemEn,
      stemUr,
      answerKeyEn,
      answerKeyUr,
      difficulty: "medium" as const,
      marks: defaultMarks,
      smartSyllabus,
      needsReview: reasons.length > 0,
      reviewReasons: [...new Set(reasons)],
      duplicateMatch: null,
      duplicateAction: "skip" as const,
    };
  });
}

export function parseSubjectiveText(
  rawText: string,
  questionType: SubjectiveQuestionType,
  smartSyllabus = "ptb-alp-2026",
) {
  return parseSubjectiveLines(linesFromText(rawText), questionType, smartSyllabus);
}

export function cleanedSubjective(value: string) {
  return stripInvisible(value).replace(/\s+/g, " ").trim();
}
