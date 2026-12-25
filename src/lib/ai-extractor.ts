import katex from "katex";

export type ExtractedDraft = {
  questionType: "mcq" | "short" | "long";
  difficulty: "easy" | "medium" | "hard";
  marks: number;
  stemEn: string;
  stemUr?: string | null;
  stemAr?: string | null;
  optionsEn?: string[] | null;
  optionsUr?: string[] | null;
  optionsAr?: string[] | null;
  correctOptionIndex?: number | null;
  answerKeyEn?: string | null;
  answerKeyUr?: string | null;
  answerKeyAr?: string | null;
  explanationEn?: string | null;
  explanationAr?: string | null;
  latexValid: boolean;
};

export type ExtractorMode = "vision_ai" | "local_parser";

const OPTION_RE =
  /^(?:[\(\[]?\s*(?:[A-Da-d]|[أبجدا]|الف|ب|ج|د)\s*[\)\].:\-]|[A-D][\.\)])\s*(.+)$/u;

function aiKey() {
  return process.env.AI_API_KEY || process.env.OPENAI_API_KEY || "";
}

export function extractorMode(): ExtractorMode {
  return aiKey() ? "vision_ai" : "local_parser";
}

export function extractorBadge(mode: ExtractorMode) {
  return mode === "vision_ai"
    ? "Configured Vision AI"
    : "Local Structured Parser (Offline Mode — set AI_API_KEY in .env for Vision OCR)";
}

export function repairLatex(text: string) {
  let out = text.replace(/\\frac\s*([^{\s]+)\s*([^{\s]+)/g, "\\frac{$1}{$2}");
  out = out.replace(/([A-Za-z0-9])\^([A-Za-z0-9]+)/g, "$1^{$2}");
  const dollars = (out.match(/\$/g) ?? []).length;
  if (dollars % 2 === 1) out += "$";
  return out;
}

export function validateLatex(text: string) {
  const chunks = [...text.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
  if (!chunks.length) return true;
  return chunks.every((tex) => {
    try {
      katex.renderToString(tex, { throwOnError: true, strict: "ignore" });
      return true;
    } catch {
      return false;
    }
  });
}

function detectType(block: string): "mcq" | "short" | "long" {
  const lower = block.toLowerCase();
  if (
    /\b(long question|long)\b/i.test(block) ||
    /تفصیلی|سوال نمبر\s*\d+|السؤال الطويل/.test(block)
  ) {
    return "long";
  }
  const optionLines = block.split(/\n/).filter((line) => OPTION_RE.test(line.trim()));
  if (optionLines.length >= 2) return "mcq";
  const inlineOptions = block.match(/(?:^|\s)[A-D][).]\s+\S/g) ?? [];
  if (inlineOptions.length >= 2) return "mcq";
  if (/\b(short|مختصر)\b/i.test(lower)) return "short";
  return optionLines.length ? "mcq" : "short";
}

function parseOptions(block: string) {
  const options: string[] = [];
  for (const line of block.split(/\n/)) {
    const match = line.trim().match(OPTION_RE);
    if (match) options.push(repairLatex(match[1].trim()));
  }
  if (options.length >= 2) return options;

  const inline = [...block.matchAll(/(?:^|\s)([A-D])[).]\s+(.+?)(?=(?:\s+[A-D][).]\s+)|(?:\s+Answer\s*:)|$)/gi)];
  if (inline.length >= 2) {
    return inline.map((match) => repairLatex(match[2].trim()));
  }
  return options;
}

function answerIndex(block: string) {
  const match = block.match(/\bAnswer\s*:\s*([A-D])\b/i);
  if (!match) return null;
  return match[1].toUpperCase().charCodeAt(0) - 65;
}

function stripOptions(block: string) {
  return block
    .split(/\n/)
    .filter((line) => !OPTION_RE.test(line.trim()))
    .join("\n")
    .replace(/^(?:Q(?:uestion)?\s*\d+[:.)-]?|سوال نمبر\s*\d+[:.)-]?|السؤال\s*\d+[:.)-]?)\s*/i, "")
    .trim();
}

function isUrdu(text: string) {
  return /[\u0600-\u06FF]/.test(text) && /[ےیگچپٹڈڑں]/.test(text);
}

function isArabic(text: string) {
  return /[\u0600-\u06FF]/.test(text) && !isUrdu(text);
}

export function parseStructuredText(raw: string): ExtractedDraft[] {
  const text = raw.replace(/\r/g, "").trim();
  if (!text) return [];
  const blocks = text
    .split(/\n\s*\n|(?=^(?:Q(?:uestion)?\s*\d+|Long Question|سوال نمبر|السؤال))/im)
    .map((b) => b.trim())
    .filter((b) => b.length > 8);

  return blocks.map((block) => {
    const repaired = repairLatex(block);
    const type = detectType(repaired);
    const options = type === "mcq" ? parseOptions(repaired) : [];
    const withoutAnswer = repaired.replace(/\s+Answer\s*:\s*[A-D]\b.*$/i, "").trim();
    const stemSource = type === "mcq" ? withoutAnswer.replace(/\s+[A-D][).]\s+.*$/i, "").trim() : withoutAnswer;
    const stem = repairLatex(stripOptions(stemSource) || stemSource || repaired);
    const urdu = isUrdu(stem);
    const arabic = isArabic(stem);
    const marks = type === "long" ? 5 : type === "short" ? 2 : 1;
    return {
      questionType: type,
      difficulty: type === "long" ? "hard" : "medium",
      marks,
      stemEn: urdu || arabic ? stem : stem,
      stemUr: urdu ? stem : null,
      stemAr: arabic ? stem : null,
      optionsEn: options.length ? options : null,
      optionsUr: urdu && options.length ? options : null,
      optionsAr: arabic && options.length ? options : null,
      correctOptionIndex: type === "mcq" ? (answerIndex(repaired) ?? 0) : null,
      latexValid: validateLatex(stem) && options.every((o) => validateLatex(o)),
    } satisfies ExtractedDraft;
  });
}

async function callVisionAi(input: {
  text?: string;
  imageDataUrl?: string | null;
}): Promise<ExtractedDraft[] | null> {
  const key = aiKey();
  if (!key) return null;
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.AI_MODEL || "gpt-4o-mini";
  const content: Array<Record<string, unknown>> = [
    {
      type: "text",
      text:
        "Extract exam questions as JSON {questions:[{questionType,difficulty,marks,stemEn,stemUr,stemAr,optionsEn,optionsUr,optionsAr,correctOptionIndex,answerKeyEn,explanationEn}]}. Keep KaTeX in $...$. Classify mcq/short/long.",
    },
  ];
  if (input.text) content.push({ type: "text", text: input.text });
  if (input.imageDataUrl) {
    content.push({ type: "image_url", image_url: { url: input.imageDataUrl } });
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content }],
    }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { questions?: ExtractedDraft[] };
    return (parsed.questions ?? []).map((q) => ({
      ...q,
      stemEn: repairLatex(q.stemEn),
      latexValid: validateLatex(q.stemEn ?? ""),
    }));
  } catch {
    return null;
  }
}

export async function extractQuestions(input: {
  text?: string;
  imageDataUrl?: string | null;
}): Promise<{ mode: ExtractorMode; drafts: ExtractedDraft[]; note?: string }> {
  const mode = extractorMode();
  if (mode === "vision_ai") {
    const ai = await callVisionAi(input);
    if (ai?.length) return { mode, drafts: ai };
  }
  const text = input.text?.trim() ?? "";
  if (!text && input.imageDataUrl) {
    return {
      mode: "local_parser",
      drafts: [],
      note: "Image stored. Paste transcribed text or set AI_API_KEY for Vision OCR.",
    };
  }
  return { mode: "local_parser", drafts: parseStructuredText(text) };
}

export function similarity(a: string, b: string) {
  const tok = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/g, " ")
        .split(/\s+/)
        .filter(Boolean),
    );
  const A = tok(a);
  const B = tok(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter += 1;
  return inter / new Set([...A, ...B]).size;
}
