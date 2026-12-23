import { OFFICIAL_PRESETS, type OfficialPreset } from "@/data/official-pk-schemes";
import type { PairingRow, SmartRow } from "./syllabus-parser";

export type SyllabusPreset = OfficialPreset;

export const SYLLABUS_PRESETS: SyllabusPreset[] = [
  ...OFFICIAL_PRESETS,
  {
    id: "qudurat-quant-verbal",
    name: "Saudi Qudurat Quantitative + Verbal Mock Blueprint",
    group: "GCC",
    curriculumSlug: "qudurat",
    gradeSlug: "gat",
    subjectSlug: "quantitative",
    academicYear: "2026",
    sourceUrl: "",
    notification: "Existing Miqyas Qudurat blueprint",
    notes: "GCC mock blueprint already used by the paper builder.",
    totalMarks: null,
    smartRows: [
      { chapterNo: 1, chapterTitle: "Arithmetic", status: "included", includedTopics: "percent, ratio", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Algebra", status: "included", includedTopics: "linear equations", excludedTopics: "" },
      { chapterNo: 3, chapterTitle: "Geometry", status: "included", includedTopics: "area, angles", excludedTopics: "" },
    ] satisfies SmartRow[],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Arithmetic", mcq: 8, short: 0, longSlot: "", marks: 8 },
      { chapterNo: 2, chapterTitle: "Algebra", mcq: 8, short: 0, longSlot: "", marks: 8 },
      { chapterNo: 3, chapterTitle: "Geometry", mcq: 6, short: 0, longSlot: "", marks: 6 },
    ] satisfies PairingRow[],
    chapters: [
      { chapterNo: 1, title: "Arithmetic" },
      { chapterNo: 2, title: "Algebra" },
      { chapterNo: 3, title: "Geometry" },
    ],
  },
];
