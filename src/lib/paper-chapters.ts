export type PaperChapter = {
  number: number;
  name: string;
};

export function chaptersFromQuestions(
  questions: { chapterId?: string; chapterName?: string; chapterNumber?: number }[],
): PaperChapter[] {
  const seen = new Map<string, PaperChapter>();
  for (const question of questions) {
    const key = question.chapterId || question.chapterName || "";
    if (!key || seen.has(key)) continue;
    seen.set(key, {
      number: question.chapterNumber ?? 0,
      name: question.chapterName || "Chapter",
    });
  }
  return [...seen.values()].sort((a, b) => a.number - b.number || a.name.localeCompare(b.name));
}

export function chapterHeaderLabel(chapters: PaperChapter[]) {
  if (!chapters.length) return "";
  if (chapters.length === 1) {
    const chapter = chapters[0];
    return chapter.number ? `Ch. ${chapter.number}: ${chapter.name}` : chapter.name;
  }
  return chapters
    .map((chapter) => (chapter.number ? `Ch. ${chapter.number} ${chapter.name}` : chapter.name))
    .join("  •  ");
}
