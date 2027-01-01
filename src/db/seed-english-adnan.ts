import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { chapters, curricula, grades, questionAnswers, questions, subjects } from "./schema";
import { questionTypeId } from "../lib/catalog-refs";
import { deleteSeedQuestions } from "../lib/seed-delete";

type Db = ReturnType<typeof drizzle>;

type AdnanQuestion = {
  number: number;
  stemEn: string;
  stemUr: string | null;
  optionsEn: string[];
  optionsUr: string[] | null;
  answer: "A" | "B" | "C" | "D";
};

type AdnanBank = {
  chapters: {
    chapter: number;
    slug: string;
    expected: number;
    count: number;
    questions: AdnanQuestion[];
  }[];
};

const LETTERS = ["A", "B", "C", "D"] as const;

function normalizeStem(stem: string) {
  return stem.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() || stem.trim();
}

function stemKey(chapterId: string, stem: string) {
  return `${chapterId}::${normalizeStem(stem)}`;
}

function questionTag(chapter: number, number: number) {
  return `adnan-english9-ch${chapter}-q${number}`;
}

function isEnglishAdnan(tags: string[] | null | undefined) {
  return (tags ?? []).some((tag) => tag === "adnan-english9" || tag.startsWith("adnan-english9-"));
}

function displayStems(items: AdnanQuestion[]) {
  const used = new Set<string>();
  let carried = "";
  const stems = new Map<number, string>();
  for (const item of items) {
    const printed = item.stemEn.trim();
    if (printed) {
      if (/^tick correct spelling$/i.test(printed)) carried = printed;
      else carried = "";
    }
    let stem = printed || carried || `Question ${item.number}`;
    if (used.has(stem)) stem = `${stem} (${item.number})`;
    used.add(stem);
    stems.set(item.number, stem);
  }
  return stems;
}

export async function seedEnglishAdnan(db: Db) {
  const bank = JSON.parse(
    readFileSync(path.join(process.cwd(), "src/db/data/english-9-adnan.json"), "utf8"),
  ) as AdnanBank;

  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!curriculum) throw new Error("PTB curriculum missing");
  const grade = (
    await db
      .select()
      .from(grades)
      .where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, "9")))
      .limit(1)
  )[0];
  if (!grade) throw new Error("PTB Class 9 missing");
  const subject = (
    await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, "english")))
      .limit(1)
  )[0];
  if (!subject) throw new Error("PTB Class 9 English missing");

  const subjectChapters = await db.select().from(chapters).where(eq(chapters.subjectId, subject.id));
  const chapterIds = subjectChapters.map((chapter) => chapter.id);
  const existingSubject = chapterIds.length
    ? await db.select().from(questions).where(inArray(questions.chapterId, chapterIds))
    : [];
  const existingByStem = new Map(existingSubject.map((row) => [stemKey(row.chapterId, row.stemEn), row]));
  const existingByTag = new Map<string, (typeof existingSubject)[number]>();
  for (const row of existingSubject) {
    for (const tag of row.syllabusTags ?? []) existingByTag.set(tag, row);
  }

  let inserted = 0;
  let updated = 0;
  let matchedExisting = 0;

  const bankTags = new Set(
    bank.chapters.flatMap((chapterBank) =>
      chapterBank.questions.map((item) => questionTag(chapterBank.chapter, item.number)),
    ),
  );
  let removed = 0;
  for (const row of existingSubject) {
    const tags = row.syllabusTags ?? [];
    const stable = tags.find((tag) => /^adnan-english9-ch\d+-q\d+$/.test(tag));
    if (!stable || bankTags.has(stable) || !isEnglishAdnan(tags)) continue;
    const result = await deleteSeedQuestions(db, [row.id], "english stale bank tag");
    if (!result.deleted.includes(row.id)) continue;
    existingByTag.delete(stable);
    existingByStem.delete(stemKey(row.chapterId, row.stemEn));
    removed += 1;
  }

  for (const chapterBank of bank.chapters) {
    const chapter =
      subjectChapters.find((row) => row.sortOrder === chapterBank.chapter) ??
      subjectChapters.find((row) => row.slug === chapterBank.slug);
    if (!chapter) {
      throw new Error(`Class 9 English chapter ${chapterBank.chapter} (${chapterBank.slug}) missing`);
    }
    if (chapterBank.questions.length !== chapterBank.count) {
      throw new Error(
        `Chapter ${chapterBank.chapter} bank has ${chapterBank.questions.length} questions, expected ${chapterBank.count}`,
      );
    }
    const stems = displayStems(chapterBank.questions);

    for (const item of chapterBank.questions) {
      const letterIndex = LETTERS.indexOf(item.answer);
      if (letterIndex < 0 || item.optionsEn.length !== 4) {
        throw new Error(`Bad question ch${chapterBank.chapter} #${item.number}`);
      }
      if (new Set(item.optionsEn.map((opt) => opt.trim())).size < 4 || item.optionsEn.some((opt) => !opt.trim())) {
        throw new Error(`Incomplete or identical options ch${chapterBank.chapter} #${item.number}`);
      }
      const stemEn = stems.get(item.number) ?? "";
      if (!stemEn) throw new Error(`Missing stem ch${chapterBank.chapter} #${item.number}`);
      const correct = letterIndex as 0 | 1 | 2 | 3;
      const tag = questionTag(chapterBank.chapter, item.number);
      const tagged = existingByTag.get(tag);
      const stemMatch = existingByStem.get(stemKey(chapter.id, stemEn));
      const stemOwnedByOther =
        !!stemMatch &&
        (stemMatch.syllabusTags ?? []).some(
          (value) => /^adnan-english9-ch\d+-q\d+$/.test(value) && value !== tag,
        );
      const prior = tagged ?? (stemOwnedByOther ? undefined : stemMatch);
      if (prior) {
        updated += 1;
        if (!tagged && !isEnglishAdnan(prior.syllabusTags)) matchedExisting += 1;
        const tags = new Set([
          ...(prior.syllabusTags ?? []).filter((value) => !value.startsWith("adnan-english9")),
          "adnan-english9",
          `adnan-english9-ch${chapterBank.chapter}`,
          tag,
        ]);
        await db
          .update(questions)
          .set({
            chapterId: chapter.id,
            questionTypeId: await questionTypeId("mcq"),
            syllabusTags: [...tags],
            stemEn,
            stemUr: null,
            optionsEn: item.optionsEn,
            optionsUr: null,
            correctOptionIndex: correct,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: null,
            boardTag: "PTB",
          })
          .where(eq(questions.id, prior.id));
        const answerUpdate = await db
          .update(questionAnswers)
          .set({
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: null,
          })
          .where(eq(questionAnswers.questionId, prior.id))
          .returning({ id: questionAnswers.id });
        if (!answerUpdate.length) {
          await db.insert(questionAnswers).values({
            questionId: prior.id,
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: null,
            explanationEn: `Answer key ${item.answer} from the chapter PDF.`,
          });
        }
        existingByStem.delete(stemKey(prior.chapterId, prior.stemEn));
        prior.stemEn = stemEn;
        prior.chapterId = chapter.id;
        prior.syllabusTags = [...tags];
        existingByStem.set(stemKey(chapter.id, stemEn), prior);
        existingByTag.set(tag, prior);
        continue;
      }

      const row = (
        await db
          .insert(questions)
          .values({
            chapterId: chapter.id,
            curriculumId: curriculum.id,
            questionTypeId: await questionTypeId("mcq"),
            difficulty: "medium",
            marks: 1,
            stemEn,
            stemUr: null,
            optionsEn: item.optionsEn,
            optionsUr: null,
            correctOptionIndex: correct,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: null,
            explanationEn: `Answer key ${item.answer} from Adnan Sheeraz Test System, Class 9 English chapter ${chapterBank.chapter}, question ${item.number}.`,
            boardTag: "PTB",
            isCustom: false,
            syllabusTags: ["adnan-english9", `adnan-english9-ch${chapterBank.chapter}`, tag],
            smartSyllabusStatus: "included",
            smartSyllabus2027: true,
          })
          .returning()
      )[0];
      await db.insert(questionAnswers).values({
        questionId: row.id,
        correctOptionIndex: correct,
        correctOptionLetter: item.answer,
        answerKeyEn: item.optionsEn[correct],
        answerKeyUr: null,
        explanationEn: `Answer key ${item.answer} from the chapter PDF.`,
      });
      existingByStem.set(stemKey(chapter.id, stemEn), row);
      existingByTag.set(tag, row);
      existingSubject.push(row);
      inserted += 1;
    }
  }

  console.log(
    `Adnan English bank: inserted ${inserted}, updated ${updated}, matched existing ${matchedExisting}, removed ${removed}.`,
  );
  return { inserted, updated, matchedExisting, removed };
}
