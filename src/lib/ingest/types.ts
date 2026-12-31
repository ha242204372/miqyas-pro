export const INGEST_ENGINE_VERSION = "3";
export const READY_CONFIDENCE = 95;

export const INGEST_PROFILES = [
  "biology-table",
  "maths",
  "physics",
  "chemistry",
  "chemistry-tech-urdu",
  "general-science",
  "english-split-number",
  "urdu-only-rtl",
  "computer-science",
] as const;

export type IngestProfileId = (typeof INGEST_PROFILES)[number];

export type GlyphFlags = {
  superscript: boolean;
  subscript: boolean;
  times: boolean;
  sqrt: boolean;
  logBase: boolean;
  logBaseMissing?: boolean;
};

export type IngestBucket = "ready" | "needs_fix" | "already_in_bank";

export type DuplicateAction = "skip" | "update";

export type IngestDuplicateMatch = {
  id: string;
  stemEn: string;
  chapterId: string;
};

export type IngestQuestion = {
  localId: string;
  number: number;
  stemEn: string;
  stemUr: string;
  optionsEn: [string, string, string, string];
  optionsUr: [string, string, string, string];
  correctOptionIndex: number | null;
  answer: string;
  difficulty: "easy" | "medium" | "hard";
  marks: number;
  page: number;
  bbox: [number, number, number, number] | null;
  glyphs: GlyphFlags;
  confidence: number;
  bucket: IngestBucket;
  reasons: string[];
  extractorReasons: string[];
  duplicateMatch: IngestDuplicateMatch | null;
  duplicateAction: DuplicateAction;
  cropUrl: string | null;
};

export type IngestDetect = {
  pageCount: number;
  headerText: string;
  profile: IngestProfileId | null;
  chapterNumber: number | null;
  classLabel: string | null;
  board: string | null;
  fingerprint: {
    urduChars: number;
    latinChars: number;
    bilingual: boolean;
    urduOnly: boolean;
    englishOnly: boolean;
    adnanHeader: boolean;
  };
  textChars?: number;
  scanned?: boolean;
};

export type IngestSummary = {
  total: number;
  ready: number;
  needsFix: number;
  alreadyInBank: number;
};

export type IngestParseResult = {
  saved: false;
  cached: boolean;
  fileHash: string;
  fileName: string;
  profile: IngestProfileId;
  engine: string;
  pageCount: number;
  headerText: string;
  detect: IngestDetect;
  summary: IngestSummary;
  questions: IngestQuestion[];
};

export type RawExtractQuestion = {
  number: number;
  stemEn: string;
  stemUr: string;
  optionsEn: string[];
  optionsUr: string[];
  answer: string;
  page?: number | null;
  valid?: boolean;
  reasons?: string[];
  bbox?: [number, number, number, number] | null;
  glyphs?: GlyphFlags;
};
