import type { PairingRow, SmartRow } from "./syllabus-parser";

export type SyllabusPreset = {
  id: string;
  name: string;
  curriculumSlug: string;
  gradeSlug: string;
  subjectSlug: string;
  academicYear: string;
  smartRows: SmartRow[];
  pairingRows: PairingRow[];
};

export const SYLLABUS_PRESETS: SyllabusPreset[] = [
  {
    id: "ptb-9-physics-2027",
    name: "PTB 9th Physics Smart Syllabus 2027 + Pairing Scheme",
    curriculumSlug: "ptb",
    gradeSlug: "9",
    subjectSlug: "physics",
    academicYear: "2027",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Kinematics", status: "included", includedTopics: "1.1, 1.2, 1.3", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Dynamics", status: "partial", includedTopics: "2.1, 2.2", excludedTopics: "2.4 friction details" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Kinematics", mcq: 4, short: 3, longSlot: "Q5(a)", marks: 18 },
      { chapterNo: 2, chapterTitle: "Dynamics", mcq: 4, short: 3, longSlot: "Q5(b)", marks: 18 },
    ],
  },
  {
    id: "ptb-10-chemistry-2027",
    name: "PTB 10th Chemistry Smart Syllabus 2027 + Pairing Scheme",
    curriculumSlug: "ptb",
    gradeSlug: "10",
    subjectSlug: "chemistry",
    academicYear: "2027",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Acids, Bases and Salts", status: "included", includedTopics: "1.1, 1.2", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Organic Chemistry", status: "partial", includedTopics: "2.1", excludedTopics: "2.3 polymers" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Acids, Bases and Salts", mcq: 6, short: 4, longSlot: "Q5(a)", marks: 22 },
      { chapterNo: 2, chapterTitle: "Organic Chemistry", mcq: 6, short: 4, longSlot: "Q5(b)", marks: 22 },
    ],
  },
  {
    id: "ptb-10-physics-2027",
    name: "PTB 10th Physics Smart Syllabus 2027 + Pairing Scheme",
    curriculumSlug: "ptb",
    gradeSlug: "10",
    subjectSlug: "physics",
    academicYear: "2027",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Simple Harmonic Motion", status: "included", includedTopics: "1.1, 1.2", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Sound", status: "excluded", includedTopics: "", excludedTopics: "2.1-2.4" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Simple Harmonic Motion", mcq: 5, short: 3, longSlot: "Q6(a)", marks: 19 },
      { chapterNo: 2, chapterTitle: "Sound", mcq: 3, short: 2, longSlot: "Q6(b)", marks: 15 },
    ],
  },
  {
    id: "ptb-9-math-2027",
    name: "PTB 9th Mathematics Smart Syllabus 2027 + Pairing Scheme",
    curriculumSlug: "ptb",
    gradeSlug: "9",
    subjectSlug: "mathematics",
    academicYear: "2027",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Matrices and Determinants", status: "included", includedTopics: "1.1, 1.2", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Logarithms", status: "excluded", includedTopics: "", excludedTopics: "2.1-2.3" },
      { chapterNo: 3, chapterTitle: "Algebraic Expressions", status: "included", includedTopics: "3.1, 3.2", excludedTopics: "" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Matrices and Determinants", mcq: 3, short: 2, longSlot: "Q5(a)", marks: 15 },
      { chapterNo: 2, chapterTitle: "Logarithms", mcq: 2, short: 1, longSlot: "Q5(b)", marks: 12 },
      { chapterNo: 3, chapterTitle: "Algebraic Expressions", mcq: 3, short: 2, longSlot: "Q6(a)", marks: 15 },
    ],
  },
  {
    id: "fbise-2026-science",
    name: "FBISE 2026 50% MCQ SLO Pairing Scheme (9th/10th Science)",
    curriculumSlug: "fbise",
    gradeSlug: "9",
    subjectSlug: "physics",
    academicYear: "2026",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Kinematics", status: "included", includedTopics: "SLO direct + stimulus", excludedTopics: "" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Kinematics", mcq: 12, short: 4, longSlot: "Q5(a)", marks: 28 },
    ],
  },
  {
    id: "qudurat-quant-verbal",
    name: "Saudi Qudurat Quantitative + Verbal Mock Blueprint",
    curriculumSlug: "qudurat",
    gradeSlug: "gat",
    subjectSlug: "quantitative",
    academicYear: "2026",
    smartRows: [
      { chapterNo: 1, chapterTitle: "Arithmetic", status: "included", includedTopics: "percent, ratio", excludedTopics: "" },
      { chapterNo: 2, chapterTitle: "Algebra", status: "included", includedTopics: "linear equations", excludedTopics: "" },
      { chapterNo: 3, chapterTitle: "Geometry", status: "included", includedTopics: "area, angles", excludedTopics: "" },
    ],
    pairingRows: [
      { chapterNo: 1, chapterTitle: "Arithmetic", mcq: 8, short: 0, longSlot: "", marks: 8 },
      { chapterNo: 2, chapterTitle: "Algebra", mcq: 8, short: 0, longSlot: "", marks: 8 },
      { chapterNo: 3, chapterTitle: "Geometry", mcq: 6, short: 0, longSlot: "", marks: 6 },
    ],
  },
];
