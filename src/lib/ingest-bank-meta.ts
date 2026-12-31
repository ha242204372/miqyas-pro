export type IngestBankMeta = {
  boardTag: string;
  isCustom: boolean;
  syllabusTags: string[];
};

const BOARD_BY_CURRICULUM: Record<string, string> = {
  ptb: "PTB",
  fbise: "FBISE",
  kpk: "KPK",
  sindh: "Sindh",
  "oxford-snc": "Oxford SNC",
};

export function boardTagForCurriculum(curriculumSlug: string, override?: string | null) {
  const trimmed = override?.trim();
  if (trimmed) return trimmed;
  return BOARD_BY_CURRICULUM[curriculumSlug] ?? curriculumSlug.toUpperCase();
}

export function ingestBankMetadata(input: {
  curriculumSlug: string;
  subjectSlug: string;
  gradeSlug: string;
  chapterNumber: number;
  boardTag?: string | null;
  smartSyllabus?: string | null;
}): IngestBankMeta {
  const boardTag = boardTagForCurriculum(input.curriculumSlug, input.boardTag);
  const ptbClass9 = input.curriculumSlug === "ptb" && input.gradeSlug === "9";
  if (!ptbClass9) {
    return {
      boardTag,
      isCustom: true,
      syllabusTags: [input.smartSyllabus?.trim() || "ptb-alp-2026"],
    };
  }
  const subjectTag = `adnan-${input.subjectSlug}${input.gradeSlug}`;
  const chapter = Number.isInteger(input.chapterNumber) && input.chapterNumber > 0 ? input.chapterNumber : 0;
  return {
    boardTag,
    isCustom: false,
    syllabusTags: [
      "ptb-alp-2026",
      "ptb-pairing-2026",
      subjectTag,
      ...(chapter ? [`${subjectTag}-ch${chapter}`] : []),
    ],
  };
}
