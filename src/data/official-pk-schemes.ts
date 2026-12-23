import raw from "./official-pk-schemes.json";
import type { PairingRow, SmartRow } from "@/lib/syllabus-parser";

export type OfficialPreset = {
  id: string;
  name: string;
  group: "9th" | "11th" | "FBISE" | "GCC";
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

export const OFFICIAL_PK_SCHEMES = raw as {
  generatedFrom: string;
  generatedAt: string;
  notFound: Record<string, string>;
  presets: OfficialPreset[];
};

export const OFFICIAL_PRESETS = OFFICIAL_PK_SCHEMES.presets;
