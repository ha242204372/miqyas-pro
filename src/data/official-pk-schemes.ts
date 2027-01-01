import raw from "./official-pk-schemes.json";
import raw1012 from "./official-10th-12th-schemes.json";
import type { PairingRow, SmartRow } from "@/lib/syllabus-parser";

export type OfficialPreset = {
  id: string;
  name: string;
  group: "9th" | "10th" | "11th" | "12th" | "FBISE" | "GCC";
  curriculumSlug: string;
  gradeSlug: string;
  subjectSlug: string;
  academicYear: string;
  sourceUrl: string;
  notification: string;
  notes: string;
  totalMarks: number | null;
  smartRows: SmartRow[];
  pairingRows: PairingRow[];
  chapters: { chapterNo: number; title: string }[];
};

export type OfficialPdf = {
  filename: string;
  grade: number;
  category: string;
  pages: number;
  size_mb: number;
  sizeBytes: number;
  href: string;
};

export const OFFICIAL_PK_SCHEMES = raw as {
  generatedFrom: string;
  generatedAt: string;
  notFound: Record<string, string>;
  presets: OfficialPreset[];
};

export const OFFICIAL_10TH_12TH_SCHEMES = raw1012 as {
  generatedFrom: string;
  generatedAt: string;
  source: string;
  notFound: Record<string, unknown>;
  pdfLibrary: OfficialPdf[];
  presets: OfficialPreset[];
};

export const OFFICIAL_PRESETS: OfficialPreset[] = [
  ...OFFICIAL_PK_SCHEMES.presets,
  ...OFFICIAL_10TH_12TH_SCHEMES.presets,
];

export const OFFICIAL_PDF_LIBRARY = OFFICIAL_10TH_12TH_SCHEMES.pdfLibrary;
