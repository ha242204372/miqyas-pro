export type ChapterCandidate = {
  id: string;
  slug: string;
  nameEn: string;
  sortOrder?: number;
};

export type ChapterMatch = {
  chapterId: string | null;
  source: "filename" | "header" | "title" | "unmatched" | "ambiguous";
  reason: string;
  needsReview: boolean;
};

function sortedChapters(chapters: ChapterCandidate[]) {
  return [...chapters].sort((a, b) => {
    const aOrder = a.sortOrder && a.sortOrder > 0 ? a.sortOrder : Number.POSITIVE_INFINITY;
    const bOrder = b.sortOrder && b.sortOrder > 0 ? b.sortOrder : Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.nameEn.localeCompare(b.nameEn);
  });
}

function chapterByNumber(chapters: ChapterCandidate[], number: number) {
  if (!Number.isInteger(number) || number < 1) return null;
  const byOrder = chapters.find((chapter) => chapter.sortOrder === number);
  if (byOrder) return byOrder;
  return sortedChapters(chapters)[number - 1] ?? null;
}

function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SUBJECT_ALIASES: { slug: string; patterns: RegExp[] }[] = [
  { slug: "chemistry-tech", patterns: [/chemistry[\s-]*tech/i, /کیمسٹری\s*ٹیک/] },
  { slug: "general-science", patterns: [/general\s*science/i, /جنرل\s*سائنس/, /عمومی\s*سائنس/] },
  { slug: "ethics", patterns: [/ethics/i, /اخلاقیات/, /اخالقیات/] },
  { slug: "islamiyat-lazmi", patterns: [/islamiyat\s*lazmi/i, /islamiat\s*lazmi/i, /اسلامیات\s*لازمی/, /اسالمیات\s*الزمی/] },
  { slug: "computer-science", patterns: [/computer/i, /کمپیوٹر/] },
  { slug: "mathematics", patterns: [/math/i, /ریاضی/] },
  { slug: "chemistry", patterns: [/chemistry/i, /کیمیا/] },
  { slug: "physics", patterns: [/physics/i, /طبیعیات/, /فزکس/] },
  { slug: "biology", patterns: [/biology/i, /حیاتیات/, /بائیولوجی/] },
  { slug: "english", patterns: [/english/i, /انگریزی/] },
  { slug: "islamiat", patterns: [/islamiat/i, /اسلامیات/] },
];

export function subjectSlugFromHeader(headerText: string): string | null {
  const header = headerText || "";
  const labeled = header.match(/9\s*\(([^)]+)\)/);
  const scope = labeled?.[1] ?? header;
  for (const item of SUBJECT_ALIASES) {
    if (item.patterns.some((pattern) => pattern.test(scope))) return item.slug;
  }
  return null;
}

export function chapterNumberFromFilename(filename: string): number | null {
  const base = filename.replace(/\.pdf$/i, "").trim();
  const patterns = [
    /(?:^|[_\-\s.])(?:ch(?:apter)?|unit)[_\-\s.]*0*(\d{1,2})(?:$|[_\-\s.\-])/i,
    /^(?:ch(?:apter)?|unit)[_\-\s.]*0*(\d{1,2})$/i,
    /^0*(\d{1,2})$/,
  ];
  for (const pattern of patterns) {
    const match = base.match(pattern);
    if (match) return Number(match[1]);
  }
  return null;
}

export function chapterNumbersFromHeader(headerText: string): number[] {
  const found = new Set<number>();
  const pattern = /(?:chapter|ch\.?|unit)\s*[:.\-]?\s*0*(\d{1,2})\b/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(headerText))) {
    const number = Number(match[1]);
    if (number >= 1 && number <= 40) found.add(number);
  }
  return [...found];
}

export function chapterFromTitle(text: string, chapters: ChapterCandidate[]) {
  const haystack = normalizeTitle(text);
  if (!haystack) return [] as ChapterCandidate[];
  const hits = chapters.filter((chapter) => {
    const title = normalizeTitle(chapter.nameEn);
    const slug = normalizeTitle(chapter.slug.replace(/-/g, " "));
    return (title.length >= 4 && haystack.includes(title)) || (slug.length >= 4 && haystack.includes(slug));
  });
  hits.sort((a, b) => b.nameEn.length - a.nameEn.length);
  if (hits.length <= 1) return hits;
  const longest = hits[0]?.nameEn.length ?? 0;
  return hits.filter((chapter) => chapter.nameEn.length === longest);
}

export function matchChapter(input: {
  filename: string;
  headerText?: string;
  chapters: ChapterCandidate[];
}): ChapterMatch {
  const chapters = input.chapters;
  if (!chapters.length) {
    return { chapterId: null, source: "unmatched", reason: "No chapters are available for this subject.", needsReview: true };
  }

  const filenameNumber = chapterNumberFromFilename(input.filename);
  const filenameChapter = filenameNumber ? chapterByNumber(chapters, filenameNumber) : null;
  const headerText = input.headerText ?? "";
  const headerNumbers = headerText ? chapterNumbersFromHeader(headerText) : [];
  const headerChapters = headerNumbers
    .map((number) => chapterByNumber(chapters, number))
    .filter((chapter): chapter is ChapterCandidate => Boolean(chapter));
  const uniqueHeader = [...new Map(headerChapters.map((chapter) => [chapter.id, chapter])).values()];
  const titleHits = chapterFromTitle(`${input.filename} ${headerText}`, chapters);

  if (filenameChapter && uniqueHeader.length === 1 && uniqueHeader[0] && uniqueHeader[0].id !== filenameChapter.id) {
    return {
      chapterId: filenameChapter.id,
      source: "ambiguous",
      reason: `Filename maps to ${filenameChapter.nameEn}, but the PDF header maps to ${uniqueHeader[0].nameEn}. Confirm the chapter.`,
      needsReview: true,
    };
  }
  if (uniqueHeader.length > 1) {
    return {
      chapterId: filenameChapter?.id ?? uniqueHeader[0]?.id ?? null,
      source: "ambiguous",
      reason: "The PDF header mentions more than one chapter. Confirm the chapter.",
      needsReview: true,
    };
  }
  if (titleHits.length > 1 && !filenameChapter) {
    return {
      chapterId: null,
      source: "ambiguous",
      reason: "More than one chapter title matched. Confirm the chapter.",
      needsReview: true,
    };
  }
  if (filenameChapter) {
    return {
      chapterId: filenameChapter.id,
      source: "filename",
      reason: `Matched chapter ${filenameNumber} from the filename.`,
      needsReview: false,
    };
  }
  if (uniqueHeader.length === 1 && uniqueHeader[0]) {
    return {
      chapterId: uniqueHeader[0].id,
      source: "header",
      reason: `Matched ${uniqueHeader[0].nameEn} from the PDF header.`,
      needsReview: false,
    };
  }
  if (titleHits.length === 1 && titleHits[0]) {
    return {
      chapterId: titleHits[0].id,
      source: "title",
      reason: `Matched chapter title ${titleHits[0].nameEn}.`,
      needsReview: false,
    };
  }
  return {
    chapterId: null,
    source: "unmatched",
    reason: "Could not match a chapter from the filename or header. Choose a chapter.",
    needsReview: true,
  };
}
