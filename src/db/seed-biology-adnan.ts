import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { chapters, curricula, grades, questionAnswers, questions, subjects } from "./schema";
import { questionTypeId } from "../lib/catalog-refs";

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
    questions: AdnanQuestion[];
  }[];
};

const LETTERS = ["A", "B", "C", "D"] as const;

function normalizeStem(stem: string) {
  return stem.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export async function seedBiologyAdnan(db: Db) {
  const bank = JSON.parse(
    readFileSync(path.join(process.cwd(), "src/db/data/biology-9-adnan.json"), "utf8"),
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
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, "biology")))
      .limit(1)
  )[0];
  if (!subject) throw new Error("PTB Class 9 Biology missing");

  const subjectChapters = await db.select().from(chapters).where(eq(chapters.subjectId, subject.id));
  let inserted = 0;
  let alreadyLoaded = 0;
  const duplicates: string[] = [];

  for (const chapterBank of bank.chapters) {
    const chapter =
      subjectChapters.find((row) => row.slug === chapterBank.slug) ??
      subjectChapters.find((row) => row.sortOrder === chapterBank.chapter);
    if (!chapter) {
      throw new Error(`Class 9 Biology chapter ${chapterBank.chapter} (${chapterBank.slug}) missing`);
    }
    if (chapterBank.questions.length !== chapterBank.expected) {
      throw new Error(
        `Chapter ${chapterBank.chapter} bank has ${chapterBank.questions.length} questions, expected ${chapterBank.expected}`,
      );
    }

    const existing = await db.select().from(questions).where(eq(questions.chapterId, chapter.id));
    const existingByStem = new Map(existing.map((row) => [normalizeStem(row.stemEn), row]));

    for (const item of chapterBank.questions) {
      const letterIndex = LETTERS.indexOf(item.answer);
      if (letterIndex < 0 || item.optionsEn.length !== 4 || item.optionsUr.length !== 4) {
        throw new Error(`Bad question ch${chapterBank.chapter} #${item.number}`);
      }
      const prior = existingByStem.get(normalizeStem(item.stemEn));
      if (prior) {
        const sameOptions =
          JSON.stringify(prior.optionsEn ?? []) === JSON.stringify(item.optionsEn) &&
          JSON.stringify(prior.optionsUr ?? []) === JSON.stringify(item.optionsUr);
        if (sameOptions) {
          alreadyLoaded += 1;
          const tags = new Set([...(prior.syllabusTags ?? []), "adnan-bio9", `adnan-bio9-ch${chapterBank.chapter}`]);
          await db
            .update(questions)
            .set({
              syllabusTags: [...tags],
              stemUr: item.stemUr,
              optionsUr: item.optionsUr,
              answerKeyUr: item.optionsUr[letterIndex] ?? prior.answerKeyUr,
            })
            .where(eq(questions.id, prior.id));
          await db
            .update(questionAnswers)
            .set({ answerKeyUr: item.optionsUr[letterIndex] ?? null })
            .where(eq(questionAnswers.questionId, prior.id));
        } else {
          duplicates.push(
            `ch${chapterBank.chapter} #${item.number} matches existing stem but options differ: ${item.stemEn}`,
          );
        }
        const answer = (
          await db.select().from(questionAnswers).where(eq(questionAnswers.questionId, prior.id)).limit(1)
        )[0];
        if (!answer) {
          await db.insert(questionAnswers).values({
            questionId: prior.id,
            correctOptionIndex: prior.correctOptionIndex,
            correctOptionLetter:
              prior.correctOptionIndex === null ? null : LETTERS[prior.correctOptionIndex] ?? null,
            answerKeyEn: prior.answerKeyEn,
            answerKeyUr: prior.answerKeyUr,
          });
        }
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
            explanationEn: `Answer key ${item.answer} from Adnan Sheeraz Test System, Class 9 Biology chapter ${chapterBank.chapter}, question ${item.number}.`,
            boardTag: "PTB",
            isCustom: false,
            syllabusTags: ["adnan-bio9", `adnan-bio9-ch${chapterBank.chapter}`],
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
      inserted += 1;
    }
  }

  console.log(
    `Adnan Biology bank: inserted ${inserted}, already loaded ${alreadyLoaded}, skipped pre-existing duplicates ${duplicates.length}.`,
  );
  for (const line of duplicates) console.log(`  duplicate: ${line}`);
  return { inserted, alreadyLoaded, duplicates };
}
