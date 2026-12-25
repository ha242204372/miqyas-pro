import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, questionAnswers, questions, questionTypes, subjects } from "@/db/schema";
import { mapQuestion } from "@/lib/questions";
import type { Medium, PaperDTO, QuestionDTO, QuestionType } from "@/lib/types";

export type ReadyCategory = "chapter" | "quarter" | "half" | "full" | "board";

export type ReadyChapter = {
  id: string;
  number: number;
  name: string;
};

export type ReadyPaperSpec = {
  slug: string;
  title: string;
  category: ReadyCategory;
  chapterNumbers: number[];
  counts: { mcq: number; short: number; long: number };
  durationMinutes: number;
};

export type ReadySubjectRef = {
  curriculumId: string;
  curriculumSlug: string;
  curriculumName: string;
  boardLabel: string;
  gradeId: string;
  gradeSlug: string;
  gradeName: string;
  classSlug: string;
  subjectId: string;
  subjectSlug: string;
  subjectName: string;
};

export type ReadyPaperSummary = ReadyPaperSpec & {
  marks: number;
  questionCount: number;
  chapters: ReadyChapter[];
  href: string;
};

const BOARD_LABELS: Record<string, string> = {
  ptb: "Punjab (PTB)",
};

export function boardLabel(slug: string, name: string) {
  return BOARD_LABELS[slug] ?? name;
}

export function classSlugFor(gradeSlug: string) {
  if (!/^\d+$/.test(gradeSlug)) return gradeSlug;
  const n = Number(gradeSlug);
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}-class`;
}

export function readyHref(board: string, classSlug: string, subjectSlug?: string, paperSlug?: string) {
  const base = `/ready-papers/${board}/${classSlug}`;
  if (!subjectSlug) return base;
  if (!paperSlug) return `${base}/${subjectSlug}`;
  return `${base}/${subjectSlug}/${paperSlug}`;
}

function chapterSpan(chaptersInPaper: ReadyChapter[]) {
  if (!chaptersInPaper.length) return "";
  if (chaptersInPaper.length === 1) return `Ch. ${chaptersInPaper[0].number}: ${chaptersInPaper[0].name}`;
  return `Ch. ${chaptersInPaper[0].number}–${chaptersInPaper[chaptersInPaper.length - 1].number}`;
}

export function specsForChapters(chapterNumbers: number[], biologyShape: boolean): ReadyPaperSpec[] {
  const numbers = [...chapterNumbers].sort((a, b) => a - b);
  if (!numbers.length) return [];
  const specs: ReadyPaperSpec[] = numbers.map((number) => ({
    slug: `chapter-${number}`,
    title: `Chapter ${number} Test`,
    category: "chapter",
    chapterNumbers: [number],
    counts: { mcq: 12, short: 3, long: 1 },
    durationMinutes: 35,
  }));

  const quarters = biologyShape
    ? [
        [1, 2, 3],
        [4, 5],
        [6, 7, 8],
        [9, 10],
      ]
    : chunkChapters(numbers, 4);
  quarters.forEach((group, index) => {
    const present = group.filter((n) => numbers.includes(n));
    if (!present.length) return;
    specs.push({
      slug: `quarter-${index + 1}`,
      title: `${ordinal(index + 1)} Quarter · Ch ${present[0]}–${present[present.length - 1]}`,
      category: "quarter",
      chapterNumbers: present,
      counts: { mcq: 15, short: 6, long: 1 },
      durationMinutes: 60,
    });
  });

  const midpoint = biologyShape ? 5 : Math.ceil(numbers.length / 2);
  const firstHalf = numbers.filter((n) => (biologyShape ? n <= 5 : numbers.indexOf(n) < midpoint));
  const secondHalf = numbers.filter((n) => (biologyShape ? n >= 6 : numbers.indexOf(n) >= midpoint));
  if (firstHalf.length) {
    specs.push({
      slug: "first-half",
      title: `First Half · Ch ${firstHalf[0]}–${firstHalf[firstHalf.length - 1]}`,
      category: "half",
      chapterNumbers: firstHalf,
      counts: { mcq: 18, short: 8, long: 2 },
      durationMinutes: 90,
    });
  }
  if (secondHalf.length && secondHalf.join() !== firstHalf.join()) {
    specs.push({
      slug: "second-half",
      title: `Second Half · Ch ${secondHalf[0]}–${secondHalf[secondHalf.length - 1]}`,
      category: "half",
      chapterNumbers: secondHalf,
      counts: { mcq: 18, short: 8, long: 2 },
      durationMinutes: 90,
    });
  }
  specs.push({
    slug: "full-book",
    title: biologyShape ? "Full Book · All 10 chapters" : "Full Book",
    category: "full",
    chapterNumbers: numbers,
    counts: { mcq: 20, short: 10, long: 2 },
    durationMinutes: 120,
  });
  specs.push({
    slug: "board-pattern",
    title: biologyShape ? "PTB 9th Biology 2026/2027 ALP Board Pattern" : "Board Pattern Paper",
    category: "board",
    chapterNumbers: numbers,
    counts: { mcq: 15, short: 15, long: 3 },
    durationMinutes: 150,
  });
  return specs;
}

function chunkChapters(numbers: number[], parts: number) {
  const size = Math.max(1, Math.ceil(numbers.length / parts));
  const groups: number[][] = [];
  for (let i = 0; i < numbers.length; i += size) groups.push(numbers.slice(i, i + size));
  return groups;
}

function ordinal(n: number) {
  if (n === 1) return "1st";
  if (n === 2) return "2nd";
  if (n === 3) return "3rd";
  return `${n}th`;
}

function pickAcross(pool: QuestionDTO[], chapterIds: string[], count: number) {
  const buckets = chapterIds.map((id) => pool.filter((q) => q.chapterId === id).sort((a, b) => a.id.localeCompare(b.id)));
  const picked: QuestionDTO[] = [];
  let index = 0;
  while (picked.length < count && buckets.some((bucket) => bucket.length)) {
    const bucket = buckets[index % buckets.length];
    const next = bucket.shift();
    if (next) picked.push(next);
    index += 1;
  }
  return picked;
}

export async function listReadyCatalog() {
  const [curriculumRows, gradeRows, subjectRows, chapterRows, questionRows] = await Promise.all([
    db.select().from(curricula),
    db.select().from(grades),
    db.select().from(subjects),
    db.select().from(chapters),
    db
      .select({ chapterId: questions.chapterId })
      .from(questions),
  ]);
  const countByChapter = new Map<string, number>();
  for (const row of questionRows) countByChapter.set(row.chapterId, (countByChapter.get(row.chapterId) ?? 0) + 1);

  return curriculumRows
    .map((curriculum) => {
      const gradesFor = gradeRows
        .filter((grade) => grade.curriculumId === curriculum.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((grade) => {
          const subjectsFor = subjectRows
            .filter((subject) => subject.gradeId === grade.id)
            .map((subject) => {
              const subjectChapters = chapterRows.filter((chapter) => chapter.subjectId === subject.id);
              const questionCount = subjectChapters.reduce((sum, chapter) => sum + (countByChapter.get(chapter.id) ?? 0), 0);
              const usable = usableChapters(curriculum.slug, grade.slug, subject.slug, subjectChapters, countByChapter);
              const paperCount = specsForChapters(
                usable.map((chapter) => chapter.number),
                curriculum.slug === "ptb" && grade.slug === "9" && subject.slug === "biology",
              ).length;
              return {
                subjectId: subject.id,
                subjectSlug: subject.slug,
                subjectName: subject.nameEn,
                questionCount,
                chapterCount: usable.length,
                paperCount,
                href: readyHref(curriculum.slug, classSlugFor(grade.slug), subject.slug),
              };
            })
            .filter((subject) => subject.questionCount > 0)
            .sort((a, b) => a.subjectName.localeCompare(b.subjectName));
          return {
            gradeId: grade.id,
            gradeSlug: grade.slug,
            gradeName: grade.nameEn,
            classSlug: classSlugFor(grade.slug),
            subjectCount: subjectsFor.length,
            paperCount: subjectsFor.reduce((sum, subject) => sum + subject.paperCount, 0),
            questionCount: subjectsFor.reduce((sum, subject) => sum + subject.questionCount, 0),
            href: readyHref(curriculum.slug, classSlugFor(grade.slug)),
            subjects: subjectsFor,
          };
        })
        .filter((grade) => grade.subjectCount > 0);
      return {
        curriculumId: curriculum.id,
        curriculumSlug: curriculum.slug,
        curriculumName: curriculum.nameEn,
        boardLabel: boardLabel(curriculum.slug, curriculum.nameEn),
        href: `/ready-papers/${curriculum.slug}`,
        classCount: gradesFor.length,
        paperCount: gradesFor.reduce((sum, grade) => sum + grade.paperCount, 0),
        grades: gradesFor,
      };
    })
    .filter((curriculum) => curriculum.classCount > 0)
    .sort((a, b) => a.boardLabel.localeCompare(b.boardLabel));
}

function usableChapters(
  curriculumSlug: string,
  gradeSlug: string,
  subjectSlug: string,
  chapterRows: { id: string; nameEn: string; sortOrder: number }[],
  countByChapter: Map<string, number>,
) {
  const biology = curriculumSlug === "ptb" && gradeSlug === "9" && subjectSlug === "biology";
  return chapterRows
    .filter((chapter) => (countByChapter.get(chapter.id) ?? 0) > 0)
    .filter((chapter) => (biology ? chapter.sortOrder >= 1 && chapter.sortOrder <= 10 : true))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((chapter) => ({ id: chapter.id, number: chapter.sortOrder, name: chapter.nameEn }));
}

export async function resolveReadySubject(board: string, classSlug: string, subjectSlug: string): Promise<ReadySubjectRef | null> {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, board)).limit(1))[0];
  if (!curriculum) return null;
  const gradeRows = await db.select().from(grades).where(eq(grades.curriculumId, curriculum.id));
  const grade = gradeRows.find((row) => classSlugFor(row.slug) === classSlug || row.slug === classSlug);
  if (!grade) return null;
  const subject = (
    await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, subjectSlug)))
      .limit(1)
  )[0];
  if (!subject) return null;
  return {
    curriculumId: curriculum.id,
    curriculumSlug: curriculum.slug,
    curriculumName: curriculum.nameEn,
    boardLabel: boardLabel(curriculum.slug, curriculum.nameEn),
    gradeId: grade.id,
    gradeSlug: grade.slug,
    gradeName: grade.nameEn,
    classSlug: classSlugFor(grade.slug),
    subjectId: subject.id,
    subjectSlug: subject.slug,
    subjectName: subject.nameEn,
  };
}

async function loadSubjectQuestions(subject: ReadySubjectRef) {
  const chapterRows = await db.select().from(chapters).where(eq(chapters.subjectId, subject.subjectId));
  const countRows = chapterRows.length
    ? await db
        .select({ chapterId: questions.chapterId })
        .from(questions)
        .where(inArray(questions.chapterId, chapterRows.map((chapter) => chapter.id)))
    : [];
  const countByChapter = new Map<string, number>();
  for (const row of countRows) countByChapter.set(row.chapterId, (countByChapter.get(row.chapterId) ?? 0) + 1);
  const usable = usableChapters(subject.curriculumSlug, subject.gradeSlug, subject.subjectSlug, chapterRows, countByChapter);
  if (!usable.length) return { chapters: usable, questions: [] as QuestionDTO[], bankCount: 0 };

  const rows = await db
    .select({
      question: questions,
      questionType: questionTypes.code,
      answer: questionAnswers,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
    })
    .from(questions)
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .where(inArray(questions.chapterId, usable.map((chapter) => chapter.id)))
    .orderBy(asc(chapters.sortOrder), asc(questions.id));

  const mapped = rows.map((row) =>
    mapQuestion({
      question: row.question,
      questionType: row.questionType as QuestionType,
      answer: row.answer,
      chapterName: row.chapterName,
      chapterNumber: row.chapterNumber,
      subjectName: subject.subjectName,
      curriculumName: subject.curriculumName,
    }),
  );
  return { chapters: usable, questions: mapped, bankCount: mapped.length };
}

function assembleQuestions(spec: ReadyPaperSpec, chaptersInPaper: ReadyChapter[], pool: QuestionDTO[]) {
  const chapterIds = chaptersInPaper.map((chapter) => chapter.id);
  const inScope = pool.filter((question) => chapterIds.includes(question.chapterId));
  const mcq = pickAcross(inScope.filter((q) => q.questionType === "mcq"), chapterIds, spec.counts.mcq);
  const short = pickAcross(inScope.filter((q) => q.questionType === "short"), chapterIds, spec.counts.short);
  const long = pickAcross(inScope.filter((q) => q.questionType === "long"), chapterIds, spec.counts.long);
  return [...mcq, ...short, ...long];
}

export async function loadReadySubject(board: string, classSlug: string, subjectSlug: string) {
  const subject = await resolveReadySubject(board, classSlug, subjectSlug);
  if (!subject) return null;
  const loaded = await loadSubjectQuestions(subject);
  if (!loaded.questions.length) return null;
  const subjectChapterIds = (await db.select({ id: chapters.id }).from(chapters).where(eq(chapters.subjectId, subject.subjectId))).map((chapter) => chapter.id);
  const bankRows = subjectChapterIds.length
    ? await db.select({ id: questions.id }).from(questions).where(inArray(questions.chapterId, subjectChapterIds))
    : [];
  const biologyShape = subject.curriculumSlug === "ptb" && subject.gradeSlug === "9" && subject.subjectSlug === "biology";
  const specs = specsForChapters(loaded.chapters.map((chapter) => chapter.number), biologyShape);
  const papers: ReadyPaperSummary[] = specs.map((spec) => {
    const chaptersInPaper = loaded.chapters.filter((chapter) => spec.chapterNumbers.includes(chapter.number));
    const picked = assembleQuestions(spec, chaptersInPaper, loaded.questions);
    return {
      ...spec,
      marks: picked.reduce((sum, question) => sum + question.marks, 0),
      questionCount: picked.length,
      chapters: chaptersInPaper,
      href: readyHref(subject.curriculumSlug, subject.classSlug, subject.subjectSlug, spec.slug),
      title: spec.category === "chapter" ? `Chapter ${spec.chapterNumbers[0]} Test · ${chaptersInPaper[0]?.name ?? ""}` : spec.title,
    };
  }).filter((paper) => paper.questionCount > 0);

  return {
    subject,
    bankCount: bankRows.length,
    chapters: loaded.chapters,
    papers,
    chapterSpan,
  };
}

export async function loadReadyPaper(
  board: string,
  classSlug: string,
  subjectSlug: string,
  paperSlug: string,
  medium: Medium = "dual_en_ur",
) {
  const loaded = await loadReadySubject(board, classSlug, subjectSlug);
  if (!loaded) return null;
  const summary = loaded.papers.find((paper) => paper.slug === paperSlug);
  if (!summary) return null;
  const subjectQuestions = await loadSubjectQuestions(loaded.subject);
  const picked = assembleQuestions(summary, summary.chapters, subjectQuestions.questions);
  const paper: PaperDTO = {
    id: `ready-${loaded.subject.curriculumSlug}-${loaded.subject.classSlug}-${loaded.subject.subjectSlug}-${summary.slug}`,
    title: summary.title,
    curriculumId: loaded.subject.curriculumId,
    subjectId: loaded.subject.subjectId,
    medium,
    layoutMode: "1-P",
    watermarkText: "MIQYAS PRO",
    showAnswerKey: false,
    showOmrSheet: picked.some((question) => question.questionType === "mcq"),
    totalMarks: picked.reduce((sum, question) => sum + question.marks, 0),
    status: "published",
    headerJson: {
      institute: "Miqyas Demo Academy",
      classLabel: loaded.subject.gradeName.replace(/^Class\s+/i, ""),
      subjectLabel: loaded.subject.subjectName,
    },
    setCount: 1,
    showQr: false,
    studioJson: { durationMinutes: summary.durationMinutes },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    curriculumName: loaded.subject.curriculumName,
    subjectName: loaded.subject.subjectName,
    questions: picked.map((question, index) => ({ ...question, sortOrder: index, marksOverride: question.marks })),
  };
  return { ...loaded, summary, paper, questions: picked };
}
