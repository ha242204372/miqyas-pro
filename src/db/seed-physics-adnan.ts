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
  stemUr: string;
  optionsEn: string[];
  optionsUr: string[];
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
  return stem.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function questionTag(chapter: number, number: number) {
  return `adnan-physics9-ch${chapter}-q${number}`;
}

function isPhysicsAdnan(tags: string[] | null | undefined) {
  return (tags ?? []).some((tag) => tag === "adnan-physics9" || tag.startsWith("adnan-physics9-"));
}

export async function seedPhysicsAdnan(db: Db) {
  const bank = JSON.parse(
    readFileSync(path.join(process.cwd(), "src/db/data/physics-9-adnan.json"), "utf8"),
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
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, "physics")))
      .limit(1)
  )[0];
  if (!subject) throw new Error("PTB Class 9 Physics missing");

  const subjectChapters = await db.select().from(chapters).where(eq(chapters.subjectId, subject.id));
  let inserted = 0;
  let alreadyLoaded = 0;
  const duplicates: string[] = [];

  for (const chapterBank of bank.chapters) {
    const chapter =
      subjectChapters.find((row) => row.slug === chapterBank.slug) ??
      subjectChapters.find((row) => row.sortOrder === chapterBank.chapter);
    if (!chapter) {
      throw new Error(`Class 9 Physics chapter ${chapterBank.chapter} (${chapterBank.slug}) missing`);
    }
    if (chapterBank.questions.length !== chapterBank.count) {
      throw new Error(
        `Chapter ${chapterBank.chapter} bank has ${chapterBank.questions.length} questions, expected ${chapterBank.count}`,
      );
    }

    const existing = await db.select().from(questions).where(eq(questions.chapterId, chapter.id));
    const existingByStem = new Map(existing.map((row) => [normalizeStem(row.stemEn), row]));
    const existingByTag = new Map<string, (typeof existing)[number]>();
    for (const row of existing) {
      for (const tag of row.syllabusTags ?? []) existingByTag.set(tag, row);
    }

    for (const item of chapterBank.questions) {
      const letterIndex = LETTERS.indexOf(item.answer);
      if (letterIndex < 0 || item.optionsEn.length !== 4 || item.optionsUr.length !== 4) {
        throw new Error(`Bad question ch${chapterBank.chapter} #${item.number}`);
      }
      if (new Set(item.optionsEn.map((opt) => opt.trim())).size < 4 || item.optionsEn.some((opt) => !opt.trim())) {
        throw new Error(`Incomplete or identical options ch${chapterBank.chapter} #${item.number}`);
      }
      const tag = questionTag(chapterBank.chapter, item.number);
      const tagged = existingByTag.get(tag);
      const stemMatch = existingByStem.get(normalizeStem(item.stemEn));
      const prior = tagged ?? stemMatch;
      if (prior) {
        if (!tagged && !isPhysicsAdnan(prior.syllabusTags)) {
          duplicates.push(
            `ch${chapterBank.chapter} #${item.number} matches an existing non-Adnan stem and was left unchanged: ${item.stemEn}`,
          );
          continue;
        }
        alreadyLoaded += 1;
        const tags = new Set([
          ...(prior.syllabusTags ?? []),
          "adnan-physics9",
          `adnan-physics9-ch${chapterBank.chapter}`,
          tag,
        ]);
        const correct = letterIndex as 0 | 1 | 2 | 3;
        await db
          .update(questions)
          .set({
            syllabusTags: [...tags],
            stemEn: item.stemEn,
            stemUr: item.stemUr,
            optionsEn: item.optionsEn,
            optionsUr: item.optionsUr,
            correctOptionIndex: correct,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: item.optionsUr[correct],
            boardTag: "PTB",
          })
          .where(eq(questions.id, prior.id));
        await db
          .update(questionAnswers)
          .set({
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: item.optionsUr[correct],
          })
          .where(eq(questionAnswers.questionId, prior.id));
        const answer = (
          await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, prior.id)).limit(1)
        )[0];
        if (!answer) {
          await db.insert(questionAnswers).values({
            questionId: prior.id,
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: item.optionsUr[correct],
          });
        }
        existingByStem.set(normalizeStem(item.stemEn), prior);
        existingByTag.set(tag, prior);
        continue;
      }

      const correct = letterIndex as 0 | 1 | 2 | 3;
      const row = (
        await db
          .insert(questions)
          .values({
            chapterId: chapter.id,
            curriculumId: curriculum.id,
            questionTypeId: await questionTypeId("mcq"),
            difficulty: "medium",
            marks: 1,
            stemEn: item.stemEn,
            stemUr: item.stemUr,
            optionsEn: item.optionsEn,
            optionsUr: item.optionsUr,
            correctOptionIndex: correct,
            answerKeyEn: item.optionsEn[correct],
            answerKeyUr: item.optionsUr[correct],
            explanationEn: `Answer key ${item.answer} from Adnan Sheeraz Test System, Class 9 Physics chapter ${chapterBank.chapter}, question ${item.number}.`,
            boardTag: "PTB",
            isCustom: false,
            syllabusTags: [
              "adnan-physics9",
              `adnan-physics9-ch${chapterBank.chapter}`,
              tag,
            ],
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
        answerKeyUr: item.optionsUr[correct],
        explanationEn: `Answer key ${item.answer} from the chapter PDF.`,
      });
      existingByStem.set(normalizeStem(item.stemEn), row);
      existingByTag.set(tag, row);
      inserted += 1;
    }
  }

  const bankTags = new Set(
    bank.chapters.flatMap((chapterBank) =>
      chapterBank.questions.map((item) => questionTag(chapterBank.chapter, item.number)),
    ),
  );
  const chapterIds = subjectChapters.map((row) => row.id);
  const loaded = chapterIds.length
    ? await db.select().from(questions).where(inArray(questions.chapterId, chapterIds))
    : [];
  let removed = 0;
  for (const row of loaded) {
    const tags = row.syllabusTags ?? [];
    const stable = tags.find((tag) => /^adnan-physics9-ch\d+-q\d+$/.test(tag));
    if (!stable || bankTags.has(stable) || !isPhysicsAdnan(tags)) continue;
    const result = await deleteSeedQuestions(db, [row.id], "physics stale bank tag");
    if (result.deleted.includes(row.id)) removed += 1;
  }

  console.log(
    `Adnan Physics bank: inserted ${inserted}, updated ${alreadyLoaded}, removed ${removed}, skipped pre-existing duplicates ${duplicates.length}.`,
  );
  for (const line of duplicates) console.log(`  duplicate: ${line}`);
  return { inserted, alreadyLoaded, removed, duplicates };
}
