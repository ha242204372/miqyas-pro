export type TypeCounts = { mcq: number; short: number; long: number };

export type ChapterAvailability = Record<string, TypeCounts>;

export const EMPTY_TYPE_COUNTS: TypeCounts = { mcq: 0, short: 0, long: 0 };

export function emptyTypeCounts(): TypeCounts {
  return { ...EMPTY_TYPE_COUNTS };
}

export function addTypeCounts(left: TypeCounts, right: TypeCounts): TypeCounts {
  return {
    mcq: left.mcq + right.mcq,
    short: left.short + right.short,
    long: left.long + right.long,
  };
}

export function chapterCounts(byChapter: ChapterAvailability, chapterId: string): TypeCounts {
  return byChapter[chapterId] ?? emptyTypeCounts();
}

export function sumSelectedChapterCounts(byChapter: ChapterAvailability, selectedIds: string[]): TypeCounts {
  return selectedIds.reduce((total, chapterId) => addTypeCounts(total, chapterCounts(byChapter, chapterId)), emptyTypeCounts());
}

export function setsPossibleWithoutRepeating(availableMcq: number, mcqsPerPaper: number) {
  const available = Math.floor(Number(availableMcq));
  const perPaper = Math.floor(Number(mcqsPerPaper));
  if (!Number.isFinite(available) || !Number.isFinite(perPaper) || available <= 0 || perPaper <= 0) return 0;
  return Math.floor(available / perPaper);
}

export function mcqsExceedAvailable(requested: number, available: number) {
  const want = Math.floor(Number(requested));
  const have = Math.floor(Number(available));
  if (!Number.isFinite(want) || !Number.isFinite(have)) return false;
  return want > have;
}

export function formatChapterCountChip(counts: TypeCounts) {
  return `MCQ ${counts.mcq} · Short ${counts.short} · Long ${counts.long}`;
}

export function mediumNeedsUrduText(medium: string | null | undefined) {
  return medium === "ur";
}

export function mediumNeedsArabicText(medium: string | null | undefined) {
  return medium === "ar";
}
