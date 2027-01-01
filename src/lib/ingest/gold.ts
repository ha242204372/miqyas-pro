import { readFileSync } from "node:fs";
import path from "node:path";
import { parseIngestPdf } from "@/lib/ingest/parse";
import type { IngestProfileId } from "@/lib/ingest/types";

export type GoldFile = {
  id: string;
  pdf: string;
  bank: string;
  chapter: number;
  profile: IngestProfileId;
};

export const GOLD_SET: GoldFile[] = [
  { id: "Biology ch1", pdf: "biology-ch1.pdf", bank: "biology-9-adnan.json", chapter: 1, profile: "biology-table" },
  { id: "Maths ch2", pdf: "maths-ch2.pdf", bank: "mathematics-9-adnan.json", chapter: 2, profile: "maths" },
  { id: "Maths ch11", pdf: "maths-ch11.pdf", bank: "mathematics-9-adnan.json", chapter: 11, profile: "maths" },
  { id: "Physics ch3", pdf: "physics-ch3.pdf", bank: "physics-9-adnan.json", chapter: 3, profile: "physics" },
  { id: "Chemistry ch5", pdf: "chemistry-ch5.pdf", bank: "chemistry-9-adnan.json", chapter: 5, profile: "chemistry" },
  {
    id: "Chemistry-Tech ch5",
    pdf: "chemistry-tech-ch5.pdf",
    bank: "chemistry-tech-9-adnan.json",
    chapter: 5,
    profile: "chemistry-tech-urdu",
  },
  { id: "English ch1", pdf: "english-ch1.pdf", bank: "english-9-adnan.json", chapter: 1, profile: "english-split-number" },
  {
    id: "General Science ch6",
    pdf: "general-science-ch6.pdf",
    bank: "general-science-9-adnan.json",
    chapter: 6,
    profile: "general-science",
  },
];

type BankQuestion = {
  number: number;
  stemEn: string | null;
  stemUr: string | null;
  answer: string;
};

function fixturePdf(name: string) {
  const candidates = [
    path.join(process.cwd(), "tests/fixtures/gold/pdfs", name),
    path.join(process.cwd(), "Biology", name.replace("biology-", "")),
  ];
  for (const candidate of candidates) {
    try {
      return { path: candidate, bytes: readFileSync(candidate) };
    } catch {
      continue;
    }
  }
  throw new Error(`Missing gold PDF ${name}`);
}

function bankChapter(file: GoldFile) {
  const bank = JSON.parse(readFileSync(path.join(process.cwd(), "src/db/data", file.bank), "utf8")) as {
    chapters: { chapter: number; count: number; questions: BankQuestion[] }[];
  };
  const chapter = bank.chapters.find((item) => item.chapter === file.chapter);
  if (!chapter) throw new Error(`Missing bank chapter for ${file.id}`);
  return chapter;
}

export type GoldFileResult = {
  id: string;
  bankCount: number;
  extracted: number;
  ready: number;
  needsFix: number;
  alreadyInBank: number;
  wrongAnswers: number;
  missingBankRows: number;
  readyPct: number;
  reasons: Record<string, number>;
};

export async function runGoldFile(file: GoldFile): Promise<GoldFileResult> {
  const pdf = fixturePdf(file.pdf);
  const chapter = bankChapter(file);
  const parsed = await parseIngestPdf({
    bytes: pdf.bytes,
    fileName: file.pdf,
    profile: file.profile,
    skipCache: true,
    renderCrops: false,
  });
  const byNumber = new Map(parsed.questions.map((row) => [row.number, row]));
  let wrongAnswers = 0;
  let missingBankRows = 0;
  let readyBank = 0;
  const reasons: Record<string, number> = {};
  for (const bankRow of chapter.questions) {
    const got = byNumber.get(bankRow.number);
    if (!got) {
      missingBankRows += 1;
      continue;
    }
    if ((got.answer || "") !== (bankRow.answer || "").toUpperCase()) wrongAnswers += 1;
    if (got.reasons.length === 0 && got.confidence >= 95) readyBank += 1;
    for (const reason of got.reasons) reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  const readyPct = chapter.questions.length ? (readyBank / chapter.questions.length) * 100 : 0;
  return {
    id: file.id,
    bankCount: chapter.questions.length,
    extracted: parsed.questions.length,
    ready: parsed.summary.ready,
    needsFix: parsed.summary.needsFix,
    alreadyInBank: parsed.summary.alreadyInBank,
    wrongAnswers,
    missingBankRows,
    readyPct,
    reasons,
  };
}
