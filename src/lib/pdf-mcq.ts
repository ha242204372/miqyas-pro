export const PDF_MCQ_MAX_BYTES = 20 * 1024 * 1024;
export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export type PdfMcqDifficulty = "easy" | "medium" | "hard";
export type DuplicateAction = "skip" | "update";

export type DuplicateMatch = {
  id: string;
  stemEn: string;
  chapterId: string;
};

export type PdfSpan = { text: string; x: number; y: number };
export type PdfExtractLine = { text: string; y: number; spans: PdfSpan[] };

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

const INVISIBLE = /[\u0000\u200B\uFEFF]/;

export function stripInvisible(value: string) {
  return value.replace(/[\u0000\u200B\uFEFF]/g, "");
}

export function hasInvisible(value: string) {
  return INVISIBLE.test(value);
}

const SCRIPT_CHARS = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎]/;

export function cleanPdfText(value: string) {
  // NFKC flattens superscripts and subscripts into ordinary digits. Keep those glyphs.
  const normalized = [...stripInvisible(value)]
    .map((char) => (SCRIPT_CHARS.test(char) ? char : char.normalize("NFKC")))
    .join("");
  return normalized.replace(/\u00a0/g, " ").replace(/\u00ad/g, "-");
}

export function normalizeStem(value: string) {
  return cleanPdfText(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[^\p{L}\p{N}\p{M}⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchDuplicate(
  row: Pick<PdfMcqRow, "stemEn" | "stemUr">,
  existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[],
  chapterId: string,
): DuplicateMatch | null {
  const stemEn = normalizeStem(row.stemEn);
  const stemUr = normalizeStem(row.stemUr);
  if (!stemEn && !stemUr) return null;
  const ranked = [...existing].sort((a, b) => Number(b.chapterId === chapterId) - Number(a.chapterId === chapterId));
  for (const item of ranked) {
    const sameEn = stemEn && normalizeStem(item.stemEn) === stemEn;
    const sameUr = stemUr && item.stemUr && normalizeStem(item.stemUr) === stemUr;
    if (sameEn || sameUr) {
      return { id: item.id, stemEn: item.stemEn, chapterId: item.chapterId };
    }
  }
  return null;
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

function filledCount(options: string[]) {
  return options.filter((item) => item.trim()).length;
}

function completeUniqueOptions(options: string[], urdu: boolean) {
  if (options.length !== 4 || options.some((item) => !item.trim())) return false;
  const keys = options.map((item) => (urdu ? optionKeyUr(item) : optionKeyEn(item)));
  return new Set(keys).size === 4;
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
  needsReview?: unknown;
  reviewReasons?: unknown;
}): PdfMcqFieldErrors {
  const errors: PdfMcqFieldErrors = {};
  const stemEn = typeof row.stemEn === "string" ? row.stemEn : "";
  const stemUr = typeof row.stemUr === "string" ? row.stemUr : "";
  const optionsEn = Array.isArray(row.optionsEn) ? row.optionsEn.map((item) => String(item ?? "")) : [];
  const optionsUr = Array.isArray(row.optionsUr) ? row.optionsUr.map((item) => String(item ?? "")) : [];

  if (!stemEn.trim() && !stemUr.trim()) {
    errors.stemEn = "Enter an English stem, an Urdu stem, or both.";
  }
  if (hasInvisible(stemEn) || hasInvisible(stemUr)) {
    errors.row = "Remove zero-width characters from the stems.";
  }

  const enFilled = filledCount(optionsEn);
  const urFilled = filledCount(optionsUr);
  const enComplete = completeUniqueOptions(optionsEn, false);
  const urComplete = completeUniqueOptions(optionsUr, true);
  if (!enComplete && !urComplete) {
    if (enFilled > 0 && enFilled < 4) errors.optionsEn = "Complete all four English options (A–D), or leave them blank.";
    if (urFilled > 0 && urFilled < 4) errors.optionsUr = "Complete all four Urdu options (A–D), or leave them blank.";
    if (!errors.optionsEn && !errors.optionsUr) {
      errors.optionsEn = "Enter four unique options (A–D) in English, Urdu, or both.";
    }
  } else {
    if (enFilled > 0 && !enComplete) errors.optionsEn = "English options are only partly filled. Complete A–D or clear them.";
    if (urFilled > 0 && !urComplete) errors.optionsUr = "Urdu options are only partly filled. Complete A–D or clear them.";
  }
  if ([...optionsEn, ...optionsUr].some((item) => hasInvisible(item))) {
    errors.row = "Remove zero-width characters from the options.";
  }

  const enKeys = optionsEn.map(optionKeyEn).filter(Boolean);
  if (enKeys.length === 4 && new Set(enKeys).size !== 4) {
    errors.optionsEn = "needs_human_review: English options must be unique within the MCQ.";
  }
  const urKeys = optionsUr.map(optionKeyUr).filter(Boolean);
  if (urKeys.length === 4 && new Set(urKeys).size !== 4) {
    errors.optionsUr = "needs_human_review: Urdu options must be unique within the MCQ.";
  }
  if (stemEn.trim() && enFilled === 0) {
    errors.optionsEn = "needs_human_review: English options are empty while an English stem is present.";
  }
  if ((enFilled > 0 && enFilled < 4) || (urFilled > 0 && urFilled < 4) || (!enComplete && !urComplete)) {
    errors.row = "needs_human_review: options are incomplete or empty.";
  }
  const mathBlob = [stemEn, stemUr, ...optionsEn, ...optionsUr].join("\n");
  if (lostMathFormatting(mathBlob)) {
    errors.row = "needs_human_review: a superscript or fraction looks lost.";
  }
  if (lostInlineExpression(stemEn) || lostInlineExpression(stemUr)) {
    errors.row = "needs_human_review: the stem lost an inline expression.";
  }
  const reviewReasons = Array.isArray(row.reviewReasons) ? row.reviewReasons.map((item) => String(item)) : [];
  if (row.needsReview && reviewReasons.some((reason) => /needs_human_review|could not be paired|independent check/i.test(reason))) {
    errors.row = reviewReasons.find((reason) => /needs_human_review|could not be paired|independent check/i.test(reason)) ?? "needs_human_review";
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

export function lostMathFormatting(text: string) {
  if (/\b(?:ms|kg|cm|mm)\s*[-−]\s*\d/.test(text)) return true;
  if (/\b(?:sin|cos|tan|sec|cot|cosec)[2-9](?![0-9⁰¹²³⁴⁵⁶⁷⁸⁹])/.test(text)) return true;
  if (/×\s*10\s*N\b/.test(text) && !/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻-]/.test(text)) return true;
  if (/×\s*10\d/.test(text)) return true;
  if (/×\s*10\s+[0-9]/.test(text)) return true;
  if (/\d\s*[<>=]\s*[⁰¹²³⁴⁵⁶⁷⁸⁹]\//.test(text)) return true;
  if (/\/\d+[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(text)) return true;
  if (/\d\/\d{2}\/\S/.test(text)) return true;
  if (/\/d\d\/[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(text)) return true;
  if (/\bGmm|\/1\/d|F Gmm/.test(text)) return true;
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹]\/\d{2}\b/.test(text)) return true;
  if (/\/\(\d+\)\d\b/.test(text)) return true;
  return false;
}

export function lostInlineExpression(stem: string) {
  const text = stem.replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (/solution of\s+is\s*:/i.test(text)) return true;
  if (/\bof\s+is\s*:/i.test(text)) return true;
  if (/\bof\s+=/.test(text)) return true;
  if (/\bof\s+is\b/i.test(text) && !/\bof\s+\S+\s+is\b/i.test(text)) return true;
  return false;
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

function isOmrLine(line: string) {
  const compact = line.replace(/\s+/g, " ").trim();
  if (/\b(omr|bubble sheet|shade the correct circle|answer sheet)\b/i.test(compact)) return true;
  if (/^\d+\s*[.)]?\s*A\s*B\s*C\s*D\b/i.test(compact)) return true;
  if (/(?:^|\s)A\s+B\s+C\s+D(?:\s|$)/i.test(compact) && /\d/.test(compact)) return true;
  if (/^(?:A\s*B\s*C\s*D\s*){2,}$/i.test(compact)) return true;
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
  if (/^question no\.?\s*\d+/i.test(compact)) return true;
  if (/choose the correct answer/i.test(compact)) return true;
  if (/^\d+\s*x\s*\d+\s*=\s*\d+$/i.test(compact)) return true;
  if (/^\d+\s*\(biology\)/i.test(compact)) return true;
  if (/^ch\.\s*\d+/i.test(compact)) return true;
  if (/adnan\s+sheeraz/i.test(compact)) return true;
  if (/^9\s*\(/.test(compact)) return true;
  if (/^page\s+\d+/i.test(compact)) return true;
  if (/^\d{1,2}-\d{1,2}-\d{4}/.test(compact)) return true;
  return false;
}

function isSectionBreak(line: string) {
  return /write short answers|attempt detailed|long questions?|question no\.?\s*[2-9]/i.test(line);
}

function optionMarkers(line: string) {
  const hits: { index: number; start: number; end: number }[] = [];
  const pattern = /\(?\s*([A-Da-d])\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(line))) {
    const index = letterIndex(match[1] ?? "");
    if (index === null) continue;
    hits.push({ index, start: match.index, end: match.index + match[0].length });
  }
  return hits;
}

function splitInlineOptions(line: string) {
  const hits = optionMarkers(line);
  if (hits.length < 2) return null;
  return hits.map((hit, i) => {
    const next = hits[i + 1];
    const text = line.slice(hit.end, next ? next.start : line.length).replace(/^[\s.:\-]+/, "").trim();
    return { index: hit.index, text };
  });
}

function parseSingleOption(line: string) {
  const match = line.match(/^\s*\(?\s*([A-Da-d])\s*\)\s*(.+?)\s*$/) || line.match(/^\s*([A-Da-d])\s*[).:\-]\s*(.+?)\s*$/);
  if (!match) return null;
  const index = letterIndex(match[1] ?? "");
  if (index === null) return null;
  return { index, text: (match[2] ?? "").trim() };
}

function parseBareLetter(line: string) {
  const match = line.match(/^\s*\(?\s*([A-Da-d])\s*\)?\s*$/);
  return match ? letterIndex(match[1] ?? "") : null;
}

function questionStart(line: string, expected: number): { number: number; rest: string } | null {
  const numbered = line.match(/^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[).:\-]\s+(.+)$/i);
  if (numbered) {
    const rest = numbered[2].trim();
    if (isOmrLine(line) || /^[A-D](?:\s*[A-D]){3}$/i.test(rest)) return null;
    return { number: Number(numbered[1]), rest };
  }
  const bareOnly = line.match(/^\s*(\d{1,3})\s*$/);
  if (bareOnly) {
    const number = Number(bareOnly[1]);
    if (number >= 1 && number <= 200 && (number === expected || expected === 1)) return { number, rest: "" };
    return null;
  }
  const bareStem = line.match(/^\s*(\d{1,3})\s+(.+)$/);
  if (bareStem) {
    const number = Number(bareStem[1]);
    const rest = bareStem[2].trim();
    if (number < 1 || number > 200) return null;
    if (isOmrLine(line) || /^[A-D](?:\s+[A-D]){3}\b/i.test(rest)) return null;
    if (/^(marks?|min|biology)\b/i.test(rest)) return null;
    if (number === expected || (expected === 1 && number === 1)) return { number, rest };
  }
  return null;
}

function answerLetter(line: string) {
  const match = line.match(/^\s*(?:Answer|Correct(?:\s*option)?|Key)\s*[:\-]?\s*([A-Da-d])\s*$/i);
  return match ? letterIndex(match[1] ?? "") : null;
}

export function parseAnswerKeyText(rawText: string) {
  const key = new Map<number, number>();
  const text = cleanPdfText(rawText);
  const chunks = text.split(/[\n,;]+/);
  for (const chunk of chunks) {
    const match = chunk.trim().match(/^(\d{1,3})\s*[-.):]?\s*([A-Da-d])$/);
    if (!match) continue;
    const index = letterIndex(match[2] ?? "");
    if (index !== null) key.set(Number(match[1]), index);
  }
  return key;
}

function linesFromText(rawText: string): PdfExtractLine[] {
  return cleanPdfText(rawText)
    .replace(/\r/g, "")
    .split("\n")
    .map((text) => ({ text: text.replace(/[ \t]+/g, " ").trim(), y: 0, spans: [] }))
    .filter((line) => line.text);
}

type ColumnBand = { anchors: { index: number; x: number }[]; arabic: boolean };

function columnIndex(x: number, anchors: { index: number; x: number }[]) {
  const ordered = anchors.slice().sort((a, b) => a.x - b.x);
  if (!ordered.length) return 0;
  // Wrapped text starts at the column's left edge and stays left of the next marker.
  for (let i = ordered.length - 1; i >= 0; i -= 1) {
    if (x >= ordered[i].x - 4) return ordered[i].index;
  }
  return ordered[0].index;
}

function markerX(line: PdfExtractLine, index: number) {
  const letter = OPTION_LETTERS[index];
  const marker = line.spans.find((span) => new RegExp(`\\(?\\s*${letter}\\s*\\)`, "i").test(span.text));
  return marker?.x ?? line.spans[0]?.x ?? index;
}

function joinLineText(spans: PdfSpan[], fallback: string) {
  if (!spans.length) return fallback;
  const joined = spans.map((span) => span.text).join(" ");
  return cleanPdfText(joined).replace(/[ \t]+/g, " ").trim();
}

function mergeOptionRows(lines: PdfExtractLine[]) {
  const rows: PdfExtractLine[] = [];
  for (const line of lines) {
    const current = rows[rows.length - 1];
    const sameRow = current && line.y && current.y && Math.abs(line.y - current.y) <= 3.6;
    if (!sameRow || !current) {
      rows.push({ ...line, spans: [...line.spans] });
      continue;
    }
    const arabicOnly = isArabic(`${current.text} ${line.text}`) && !isLatin(`${current.text} ${line.text}`);
    // Keep Nastaleeq span order. Only left-to-right option rows are ordered by x.
    const spans = arabicOnly ? [...current.spans, ...line.spans] : [...current.spans, ...line.spans].sort((a, b) => a.x - b.x);
    current.spans = spans;
    current.text = joinLineText(spans, `${current.text} ${line.text}`);
  }
  return rows;
}

export function parseMcqLines(source: PdfExtractLine[], smartSyllabus = "ptb-alp-2026"): PdfMcqRow[] {
  const rawLines = source
    .map((line) => ({
      ...line,
      text: cleanPdfText(line.text).replace(/[ \t]+/g, " ").trim(),
    }))
    .filter((line) => line.text && !isOmrLine(line.text));
  const lines: PdfExtractLine[] = [];
  for (const line of rawLines) {
    if (isSectionBreak(line.text)) {
      lines.push(line);
      break;
    }
    if (!isHeaderOrFooter(line.text)) lines.push(line);
  }
  const mergedLines = mergeOptionRows(lines);
  lines.length = 0;
  lines.push(...mergedLines);

  const answerKey = parseAnswerKeyText(lines.map((line) => line.text).join("\n"));
  const blocks: { number: number; lines: PdfExtractLine[] }[] = [];
  let current: { number: number; lines: PdfExtractLine[] } | null = null;
  let expected = 1;
  let stopped = false;

  for (const line of lines) {
    if (stopped) break;
    if (isOmrLine(line.text)) break;
    if (/^answer\s*key\b/i.test(line.text)) break;
    if (isSectionBreak(line.text) && current) {
      blocks.push(current);
      current = null;
      stopped = true;
      break;
    }
    if (/^\d{1,3}\s*[-.):]?\s*[A-Da-d]$/.test(line.text) && answerKey.size > 0) continue;
    const start = questionStart(line.text, expected);
    if (start) {
      if (current) blocks.push(current);
      current = { number: start.number, lines: start.rest ? [{ ...line, text: start.rest }] : [] };
      expected = start.number + 1;
      continue;
    }
    if (current) current.lines.push(line);
  }
  if (current) blocks.push(current);

  return blocks
    .filter((block) => block.lines.length > 0)
    .map((block, blockIndex) => {
      const reasons: string[] = [];
      const optionsEn = emptyOptions();
      const optionsUr = emptyOptions();
      const stemEnParts: string[] = [];
      const stemUrParts: string[] = [];
      let correct: number | null = answerKey.get(block.number) ?? null;
      let pendingLetter: number | null = null;
      let sawOption = false;
      let columns: ColumnBand | null = null;

      const assignOption = (index: number, value: string, arabic: boolean, append = false) => {
        const cleaned = value.replace(/\s+/g, " ").trim();
        if (!cleaned) return;
        const target = arabic ? optionsUr : optionsEn;
        if (target[index] && !append) {
          const reason = `Question ${block.number}: option ${OPTION_LETTERS[index]} appeared more than once.`;
          if (!reasons.includes(reason)) reasons.push(reason);
          return;
        }
        target[index] = append && target[index] ? `${target[index]} ${cleaned}` : cleaned;
        sawOption = true;
      };

      for (const line of block.lines) {
        const answered = answerLetter(line.text);
        if (answered !== null) {
          correct = answered;
          pendingLetter = null;
          columns = null;
          continue;
        }

        const inline = splitInlineOptions(line.text);
        if (inline) {
          const arabic = isArabic(line.text) && !isLatin(line.text.replace(/\(?[A-D]\)?/gi, ""));
          const anchors = inline.map((hit) => ({ index: hit.index, x: markerX(line, hit.index) }));
          columns = { anchors, arabic };
          for (const hit of inline) assignOption(hit.index, hit.text, arabic || isArabic(hit.text));
          pendingLetter = null;
          continue;
        }

        const single = parseSingleOption(line.text);
        if (single) {
          const arabic = isArabic(single.text) && !isLatin(single.text);
          assignOption(single.index, single.text, arabic);
          const anchors: { index: number; x: number }[] = columns?.anchors.filter((anchor) => anchor.index !== single.index) ?? [];
          anchors.push({ index: single.index, x: markerX(line, single.index) });
          columns = { anchors, arabic: Boolean(columns?.arabic || arabic) };
          pendingLetter = null;
          continue;
        }

        if (columns && !questionStart(line.text, block.number + 1) && !/^answer\s*key\b/i.test(line.text)) {
          const spans = line.spans.length ? line.spans : [{ text: line.text, x: columns.anchors[0]?.x ?? 0, y: line.y }];
          const buckets = ["", "", "", ""];
          for (const span of spans) {
            const index = columnIndex(span.x, columns.anchors);
            buckets[index] = `${buckets[index]} ${span.text}`.trim();
          }
          buckets.forEach((text, index) => {
            if (text) assignOption(index, text, columns?.arabic || (isArabic(text) && !isLatin(text)), true);
          });
          continue;
        }

        const bare = parseBareLetter(line.text);
        if (bare !== null) {
          pendingLetter = bare;
          continue;
        }
        if (pendingLetter !== null) {
          assignOption(pendingLetter, line.text, isArabic(line.text) && !isLatin(line.text));
          pendingLetter = null;
          continue;
        }

        if (sawOption) continue;
        if (isArabic(line.text) && !isLatin(line.text)) stemUrParts.push(line.text);
        else stemEnParts.push(line.text);
      }

      const stemEn = stemEnParts.join(" ").replace(/\s+/g, " ").trim();
      const stemUr = stemUrParts.join(" ").replace(/\s+/g, " ").trim();
      const enComplete = completeUniqueOptions(optionsEn, false);
      const urComplete = completeUniqueOptions(optionsUr, true);
      if (!stemEn && !stemUr) reasons.push(`Question ${block.number}: no stem matched a clean pattern.`);
      if (!enComplete && !urComplete) reasons.push(`Question ${block.number}: options A–D were incomplete.`);
      if (correct === null) reasons.push(`Question ${block.number}: answer key was missing or ambiguous.`);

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
        reviewReasons: [...new Set(reasons)],
        duplicateMatch: null,
        duplicateAction: "skip" as const,
      };
    })
    .filter((row) => !isOmrLine(row.stemEn) && !/A B C D/.test(row.stemEn));
}

export function parseMcqText(rawText: string, smartSyllabus = "ptb-alp-2026"): PdfMcqRow[] {
  return parseMcqLines(linesFromText(rawText), smartSyllabus);
}

export function applyAnswerKey(rows: PdfMcqRow[], key: Map<number, number>) {
  return rows.map((row) => {
    const number = Number(row.localId.match(/^pdf-(\d+)/)?.[1] ?? "");
    const index = key.get(number);
    if (index === undefined) return row;
    const reasons = row.reviewReasons.filter((reason) => !/answer key was missing/i.test(reason));
    return {
      ...row,
      correctOptionIndex: index,
      reviewReasons: reasons,
      needsReview: reasons.length > 0,
    };
  });
}

export function validatePdfUpload(file: { name: string; type: string; size: number }, bytes: Uint8Array) {
  const name = file.name.toLowerCase();
  if (!name.endsWith(".pdf")) return "Only .pdf files are accepted.";
  if (file.type && file.type !== "application/pdf" && file.type !== "application/x-pdf") {
    return "The file MIME type must be application/pdf.";
  }
  if (file.size <= 0 || bytes.byteLength <= 0) return "The PDF file is empty.";
  if (file.size > PDF_MCQ_MAX_BYTES || bytes.byteLength > PDF_MCQ_MAX_BYTES) {
    return "PDF exceeds the 20 MB size limit.";
  }
  const header = String.fromCharCode(...bytes.subarray(0, 5));
  if (header !== "%PDF-") return "The file is not a valid PDF. The %PDF- header is missing.";
  return null;
}
