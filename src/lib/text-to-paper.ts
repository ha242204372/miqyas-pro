import type { Medium, PaperDTO, QuestionDTO, QuestionType } from "@/lib/types";

export const TEXT_TO_PAPER_SAMPLE = `Class 9 Biology
Chapter 2 Biodiversity

MCQs
1. The basic unit of life is:
(A) Tissue
(B) Organ
(C) Cell
(D) Organism
Answer: C
زندگی کی بنیادی اکائی ہے:
(A) بافت
(B) عضو
(C) خلیہ
(D) جاندار

2. Potato and tomato belong to the same:
(A) Genus
(B) Family
(C) Order
(D) Class
Answer: B
آلو اور ٹماٹر ایک ہی سے تعلق رکھتے ہیں:
(A) جنس
(B) خاندان
(C) آرڈر
(D) کلاس

Short Questions
1. Define biodiversity.
Answer: Biodiversity is the variety of living organisms in an area.
حیاتیاتی تنوع کی تعریف کریں۔
جواب: حیاتیاتی تنوع کسی علاقے میں جانداروں کی اقسام کا مجموعہ ہے۔

2. What is a species?
Answer: A species is a group of similar organisms that can interbreed.
نوع کیا ہے؟

Long Questions
1. Explain the five kingdoms of living organisms with one example of each.
Answer: The five kingdoms are Monera, Protista, Fungi, Plantae and Animalia.
جانداروں کی پانچ سلطنتیں مثالوں کے ساتھ بیان کریں۔

2. Describe the binomial nomenclature system introduced by Linnaeus.
Answer: Binomial nomenclature gives each species a two-part Latin name.
لنیئس کے متعارف کردہ ثنائی نام کے نظام کی وضاحت کریں۔
`;

export type TextToPaperQuestion = QuestionDTO & { sortOrder: number; marksOverride: number | null };

export type TextToPaperResult = {
  questions: TextToPaperQuestion[];
  medium: Medium;
  warnings: string[];
  counts: { mcq: number; short: number; long: number };
};

type SectionKind = "mcq" | "short" | "long";

function isArabic(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

function isLatin(text: string) {
  return /[A-Za-z]/.test(text);
}

function cleanLine(line: string) {
  return line.replace(/\u00a0/g, " ").replace(/\u00ad/g, "-").replace(/[ \t]+/g, " ").trim();
}

function detectSection(line: string): SectionKind | "key" | null {
  const compact = cleanLine(line);
  if (!compact) return null;
  if (/^(answer\s*key|کلید|جوابات)\b/i.test(compact)) return "key";
  if (/^(mcqs?|objective|section\s*a|حصہ\s*اول|معروضی|choose the correct)\b/i.test(compact)) return "mcq";
  if (/^(short(\s+questions?)?|section\s*b|حصہ\s*دوم|مختصر(\s*سوالات)?)\b/i.test(compact)) return "short";
  if (/^(long(\s+questions?)?|detailed|section\s*c|حصہ\s*سوم|تفصیلی(\s*سوالات)?)\b/i.test(compact)) return "long";
  return null;
}

function questionStart(line: string): { number: number; rest: string } | null {
  const numbered = cleanLine(line).match(/^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[).:\-۔]\s*(.+)$/i);
  if (!numbered) return null;
  return { number: Number(numbered[1]), rest: (numbered[2] ?? "").trim() };
}

function optionMatch(line: string): { index: number; text: string } | null {
  const match = cleanLine(line).match(/^\(?\s*([A-Da-d])\s*[).:\-]\s*(.+)$/);
  if (!match) return null;
  return { index: match[1].toUpperCase().charCodeAt(0) - 65, text: (match[2] ?? "").trim() };
}

function inlineOptions(line: string): { index: number; text: string }[] | null {
  const hits = [...cleanLine(line).matchAll(/\(?\s*([A-Da-d])\s*[).:\-]\s*([^()]+?)(?=(?:\(?\s*[A-Da-d]\s*[).:\-])|$)/g)];
  if (hits.length < 2) return null;
  return hits.map((hit) => ({ index: hit[1].toUpperCase().charCodeAt(0) - 65, text: hit[2].trim() }));
}

function answerLetter(line: string): number | null {
  const match = cleanLine(line).match(/^(?:Answer|Correct(?:\s*option)?|Key)\s*[:\-]?\s*([A-Da-d])\s*$/i);
  if (!match) return null;
  return match[1].toUpperCase().charCodeAt(0) - 65;
}

function answerText(line: string): string | null {
  const match = cleanLine(line).match(/^(?:Answer|Ans\.?|Key(?:\s*points)?|جواب|حل)\s*[:\-]\s*(.*)$/i);
  return match ? (match[1] ?? "").trim() : null;
}

function emptyOptions(): [string, string, string, string] {
  return ["", "", "", ""];
}

function splitSections(rawText: string) {
  const lines = rawText.replace(/\r/g, "").split("\n").map(cleanLine);
  const buckets: Record<SectionKind, string[]> = { mcq: [], short: [], long: [] };
  let current: SectionKind | null = null;
  let sawHeader = false;
  const preamble: string[] = [];

  for (const line of lines) {
    if (!line) continue;
    const section = detectSection(line);
    if (section === "key") {
      current = null;
      continue;
    }
    if (section) {
      current = section;
      sawHeader = true;
      continue;
    }
    if (!current) preamble.push(line);
    else buckets[current].push(line);
  }

  if (!sawHeader) {
    const looksMcq = lines.some((line) => optionMatch(line) || inlineOptions(line));
    return {
      mcq: looksMcq ? lines.join("\n") : "",
      short: looksMcq ? "" : lines.join("\n"),
      long: "",
    };
  }

  if (!buckets.mcq.length && preamble.some((line) => optionMatch(line) || inlineOptions(line))) {
    buckets.mcq.push(...preamble);
  }
  return {
    mcq: buckets.mcq.join("\n"),
    short: buckets.short.join("\n"),
    long: buckets.long.join("\n"),
  };
}

type Block = { number: number; lines: string[] };

function blocksFrom(text: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  for (const line of text.split("\n").map(cleanLine).filter(Boolean)) {
    const start = questionStart(line);
    if (start) {
      if (current) blocks.push(current);
      current = { number: start.number, lines: start.rest ? [start.rest] : [] };
      continue;
    }
    if (current) current.lines.push(line);
  }
  if (current) blocks.push(current);
  return blocks;
}

function parseMcqBlock(block: Block) {
  const optionsEn = emptyOptions();
  const optionsUr = emptyOptions();
  const stemEn: string[] = [];
  const stemUr: string[] = [];
  let correct: number | null = null;
  let sawOption = false;

  const assign = (index: number, text: string) => {
    if (index < 0 || index > 3 || !text) return;
    if (isArabic(text) && !isLatin(text)) optionsUr[index] = text;
    else optionsEn[index] = text;
    sawOption = true;
  };

  for (const line of block.lines) {
    const letter = answerLetter(line);
    if (letter !== null) {
      correct = letter;
      continue;
    }
    const inline = inlineOptions(line);
    if (inline) {
      inline.forEach((hit) => assign(hit.index, hit.text));
      continue;
    }
    const option = optionMatch(line);
    if (option) {
      assign(option.index, option.text);
      continue;
    }
    if (isArabic(line) && !isLatin(line)) stemUr.push(line);
    else if (!sawOption || isLatin(line)) stemEn.push(line);
  }

  return {
    stemEn: stemEn.join(" ").trim(),
    stemUr: stemUr.join(" ").trim(),
    optionsEn,
    optionsUr,
    correctOptionIndex: correct,
  };
}

function parseSubjectiveBlock(block: Block) {
  const stemEn: string[] = [];
  const stemUr: string[] = [];
  const answerEn: string[] = [];
  const answerUr: string[] = [];
  let inAnswer = false;

  for (const line of block.lines) {
    const answered = answerText(line);
    if (answered !== null) {
      inAnswer = true;
      if (answered) {
        if (isArabic(answered) && !isLatin(answered)) answerUr.push(answered);
        else answerEn.push(answered);
      }
      continue;
    }
    const arabic = isArabic(line) && !isLatin(line);
    if (arabic && inAnswer && !answerUr.length && !stemUr.length) {
      // Urdu stem often follows the English answer in pasted bilingual papers.
      stemUr.push(line);
      inAnswer = false;
      continue;
    }
    if (inAnswer) {
      if (arabic) answerUr.push(line);
      else answerEn.push(line);
    } else if (arabic) {
      stemUr.push(line);
    } else {
      stemEn.push(line);
    }
  }

  return {
    stemEn: stemEn.join(" ").trim(),
    stemUr: stemUr.join(" ").trim(),
    answerKeyEn: answerEn.join(" ").trim(),
    answerKeyUr: answerUr.join(" ").trim(),
  };
}

function inferMedium(rawText: string, questions: { stemEn: string; stemUr: string | null }[]): Medium {
  const hasEn = questions.some((question) => isLatin(question.stemEn)) || isLatin(rawText);
  const hasUr = questions.some((question) => isArabic(question.stemUr || "")) || isArabic(rawText);
  if (hasEn && hasUr) return "dual_en_ur";
  if (hasUr) return "ur";
  return "en";
}

function baseQuestion(index: number, type: QuestionType, marks: number): TextToPaperQuestion {
  return {
    id: `ttp-${type}-${index + 1}`,
    chapterId: "text-to-paper",
    curriculumId: "text-to-paper",
    questionType: type,
    difficulty: "medium",
    marks,
    stemEn: "",
    stemUr: null,
    stemAr: null,
    optionsEn: null,
    optionsUr: null,
    optionsAr: null,
    correctOptionIndex: null,
    answerKeyEn: null,
    answerKeyUr: null,
    answerKeyAr: null,
    explanationEn: null,
    explanationAr: null,
    boardTag: null,
    isCustom: true,
    chapterName: "Pasted text",
    chapterNumber: 0,
    sortOrder: index,
    marksOverride: marks,
  };
}

export function parseTextToPaper(rawText: string): TextToPaperResult {
  const warnings: string[] = [];
  const sections = splitSections(rawText);
  const questions: TextToPaperQuestion[] = [];

  for (const block of blocksFrom(sections.mcq)) {
    const parsed = parseMcqBlock(block);
    if (!parsed.stemEn && !parsed.stemUr) continue;
    const question = baseQuestion(questions.length, "mcq", 1);
    question.stemEn = parsed.stemEn || parsed.stemUr;
    question.stemUr = parsed.stemUr || null;
    question.optionsEn = parsed.optionsEn;
    question.optionsUr = parsed.optionsUr.some((option) => option.trim()) ? parsed.optionsUr : null;
    question.correctOptionIndex = parsed.correctOptionIndex;
    question.answerKeyEn =
      parsed.correctOptionIndex === null ? null : parsed.optionsEn[parsed.correctOptionIndex] || null;
    question.answerKeyUr =
      parsed.correctOptionIndex === null || !question.optionsUr ? null : question.optionsUr[parsed.correctOptionIndex] || null;
    if (parsed.optionsEn.filter(Boolean).length < 4 && !(question.optionsUr ?? []).filter(Boolean).length) {
      warnings.push(`MCQ ${block.number}: options A–D were incomplete.`);
    }
    questions.push(question);
  }

  for (const block of blocksFrom(sections.short)) {
    const parsed = parseSubjectiveBlock(block);
    if (!parsed.stemEn && !parsed.stemUr) continue;
    const question = baseQuestion(questions.length, "short", 2);
    question.stemEn = parsed.stemEn || parsed.stemUr;
    question.stemUr = parsed.stemUr || null;
    question.answerKeyEn = parsed.answerKeyEn || null;
    question.answerKeyUr = parsed.answerKeyUr || null;
    questions.push(question);
  }

  for (const block of blocksFrom(sections.long)) {
    const parsed = parseSubjectiveBlock(block);
    if (!parsed.stemEn && !parsed.stemUr) continue;
    const question = baseQuestion(questions.length, "long", 5);
    question.stemEn = parsed.stemEn || parsed.stemUr;
    question.stemUr = parsed.stemUr || null;
    question.answerKeyEn = parsed.answerKeyEn || null;
    question.answerKeyUr = parsed.answerKeyUr || null;
    questions.push(question);
  }

  if (!questions.length) warnings.push("No MCQ, short, or long questions were found in the pasted text.");

  return {
    questions,
    medium: inferMedium(rawText, questions),
    warnings,
    counts: {
      mcq: questions.filter((question) => question.questionType === "mcq").length,
      short: questions.filter((question) => question.questionType === "short").length,
      long: questions.filter((question) => question.questionType === "long").length,
    },
  };
}

export function paperFromTextToPaper(input: {
  title: string;
  questions: TextToPaperQuestion[];
  medium: Medium;
  institute: string;
  address: string;
  classLabel: string;
  subjectLabel: string;
  showOmrSheet: boolean;
  durationMinutes?: number | null;
  logoData?: string | null;
}): PaperDTO {
  const questions = input.questions.map((question, index) => ({
    ...question,
    sortOrder: index,
    marksOverride: question.marksOverride ?? question.marks,
  }));
  return {
    id: "text-to-paper",
    title: input.title.trim() || "Text-to-Paper",
    curriculumId: "text-to-paper",
    subjectId: "text-to-paper",
    medium: input.medium,
    layoutMode: "1-P",
    watermarkText: "MIQYAS PRO",
    showAnswerKey: false,
    showOmrSheet: input.showOmrSheet && questions.some((question) => question.questionType === "mcq"),
    totalMarks: questions.reduce((sum, question) => sum + (question.marksOverride ?? question.marks), 0),
    status: "draft",
    headerJson: {
      institute: input.institute || "Miqyas Demo Academy",
      address: input.address || "Lahore, Pakistan",
      classLabel: input.classLabel,
      subjectLabel: input.subjectLabel,
      ...(input.logoData ? { logoData: input.logoData } : {}),
    },
    setCount: 4,
    showQr: false,
    studioJson: input.durationMinutes ? { durationMinutes: input.durationMinutes } : { durationMinutes: 45 },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    curriculumName: "Text-to-Paper",
    subjectName: input.subjectLabel || "Pasted paper",
    questions,
  };
}
