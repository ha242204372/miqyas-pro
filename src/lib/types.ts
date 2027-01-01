export type Region = "PK" | "GCC";
export type Medium = "en" | "ur" | "ar" | "dual_en_ur" | "dual_en_ar";
export type LayoutMode = "1-P" | "2-P";
export type QuestionType = "mcq" | "short" | "long" | "numerical" | "example";
export type Difficulty = "easy" | "medium" | "hard";
export type MockLanguage = "en" | "ar" | "ur";

export type CatalogChapter = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  sortOrder?: number;
  smartSyllabusStatus?: "included" | "partial" | "excluded";
};

export type CatalogSubject = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  chapters: CatalogChapter[];
};

export type CatalogGrade = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  subjects: CatalogSubject[];
};

export type CatalogCurriculum = {
  id: string;
  slug: string;
  region: Region;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  grades: CatalogGrade[];
};

export type QuestionDTO = {
  id: string;
  chapterId: string;
  curriculumId: string;
  questionType: QuestionType;
  difficulty: Difficulty;
  marks: number;
  stemEn: string;
  stemUr: string | null;
  stemAr: string | null;
  optionsEn: string[] | null;
  optionsUr: string[] | null;
  optionsAr: string[] | null;
  correctOptionIndex: number | null;
  answerKeyEn: string | null;
  answerKeyUr: string | null;
  answerKeyAr: string | null;
  explanationEn: string | null;
  explanationUr?: string | null;
  explanationAr: string | null;
  boardTag: string | null;
  isCustom: boolean;
  ownerScope?: string | null;
  sourceLabel?: "Your academy" | "Exercise" | "Past paper" | "Additional";
  sloId?: string | null;
  syllabusTags?: string[];
  chapterName?: string;
  chapterNumber?: number;
  smartSyllabusStatus?: "included" | "partial" | "excluded";
  smartSyllabus2027?: boolean;
  subjectName?: string;
  curriculumName?: string;
  region?: Region;
};

export type PaperDTO = {
  id: string;
  title: string;
  curriculumId: string;
  subjectId: string;
  medium: Medium;
  layoutMode: LayoutMode;
  watermarkText: string | null;
  showAnswerKey: boolean;
  showOmrSheet: boolean;
  totalMarks: number;
  status: "draft" | "published";
  headerJson: Record<string, string> | null;
  setCount?: number;
  orPairing?: boolean;
  answerSpace?: string;
  twoUp?: boolean;
  showRubric?: boolean;
  showQr?: boolean;
  studioJson?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
  curriculumName?: string;
  subjectName?: string;
  region?: Region;
  questions?: (QuestionDTO & { sortOrder: number; marksOverride: number | null })[];
};
