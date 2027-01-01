export type CatalogSubjectSeed = {
  slug: string;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  chapters: number;
};

export const PTB_CLASS9_EXTRA_SUBJECTS: CatalogSubjectSeed[] = [
  {
    slug: "chemistry-tech",
    nameEn: "Chemistry-Tech",
    nameAr: "الكيمياء التقنية",
    nameUr: "کیمسٹری ٹیک",
    chapters: 11,
  },
  {
    slug: "general-science",
    nameEn: "General Science",
    nameAr: "العلوم العامة",
    nameUr: "جنرل سائنس",
    chapters: 6,
  },
  {
    slug: "ethics",
    nameEn: "Ethics",
    nameAr: "الأخلاق",
    nameUr: "اخلاقیات",
    chapters: 5,
  },
  {
    slug: "islamiyat-lazmi",
    nameEn: "Islamiyat Lazmi",
    nameAr: "إسلاميات لازمي",
    nameUr: "اسلامیات لازمی",
    chapters: 6,
  },
];

export const PTB_CLASS9_CHAPTER_MINIMUMS: Record<string, number> = {
  chemistry: 11,
  "computer-science": 9,
  english: 11,
  mathematics: 13,
  physics: 9,
  biology: 10,
  "chemistry-tech": 11,
  "general-science": 6,
  ethics: 5,
  "islamiyat-lazmi": 6,
};

export function neutralChapterTitle(number: number) {
  return { nameEn: `Chapter ${number}`, nameAr: `Chapter ${number}`, nameUr: `باب ${number}`, slug: `chapter-${number}` };
}
