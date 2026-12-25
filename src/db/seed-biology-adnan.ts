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

const PREVIOUS_OPTIONS: Record<string, string[]> = {
  "2:43": ["0.5 million", "million", "1.5 million", "million"],
  "2:78": ["0.5 million", "million", "1.5 million", "million"],
  "4:80": ["chromosomes", "chromosomes", "8 chromosomes", "chromosomes"],
  "6:75": ["carbon atoms", "carbon atoms", "carbon atoms", "carbon atoms"],
  "8:38": ["ATP", "ATP", "ATP", "ATP"],
};

const PREVIOUS_STEMS = JSON.parse(
  readFileSync(path.join(process.cwd(), "src/db/data/biology-9-adnan-previous-stems.json"), "utf8"),
) as { chapter: number; number: number; stemEn: string }[];

const PREVIOUS_STEM_BY_QUESTION = new Map(
  PREVIOUS_STEMS.map((row) => [`${row.chapter}:${row.number}`, row.stemEn]),
);

const LEGACY_STEMS: Record<string, string> = {
  "4:92":
    "What causes the number of chromosomes to reduce to half when a cell divides by meiosis? Separation of sister Separation of homologous chromatids of all the",
  "4:96": "Meiosis was discov1876ered in 1876 by a German biologist: 1876",
  "5:3":
    "Which of the following demonstrates the levels of organization of the body, from simplest to most complex? Cell → Organ → Tissue →Organelle → Cell → TissueTissue → Cell → OrganelleOrgan system → Tissue →",
  "8:25": "ATP is made during: Energy-consumingEnergy-releasing",
  "9:83":
    "Active transport is the movement of ions or molecules: From higher to lowerFrom lower to higher From higher to lower",
};

function normalizeStem(stem: string) {
  return stem.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function questionTag(chapter: number, number: number) {
  return `adnan-bio9-ch${chapter}-q${number}`;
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
    const existingByTag = new Map<string, (typeof existing)[number]>();
    for (const row of existing) {
      for (const tag of row.syllabusTags ?? []) existingByTag.set(tag, row);
    }

    for (const item of chapterBank.questions) {
      const letterIndex = LETTERS.indexOf(item.answer);
      if (letterIndex < 0 || item.optionsEn.length !== 4 || item.optionsUr.length !== 4) {
        throw new Error(`Bad question ch${chapterBank.chapter} #${item.number}`);
      }
      const tag = questionTag(chapterBank.chapter, item.number);
      const legacyStem = LEGACY_STEMS[`${chapterBank.chapter}:${item.number}`];
      const previousStem = PREVIOUS_STEM_BY_QUESTION.get(`${chapterBank.chapter}:${item.number}`);
      const prior =
        existingByTag.get(tag) ??
        existingByStem.get(normalizeStem(item.stemEn)) ??
        (previousStem ? existingByStem.get(normalizeStem(previousStem)) : undefined) ??
        (legacyStem ? existingByStem.get(normalizeStem(legacyStem)) : undefined);
      if (prior) {
        const adnanRow =
          (prior.syllabusTags ?? []).includes("adnan-bio9") ||
          existingByTag.get(tag)?.id === prior.id ||
          normalizeStem(prior.stemEn) === normalizeStem(item.stemEn) ||
          Boolean(previousStem && normalizeStem(prior.stemEn) === normalizeStem(previousStem));
        const previousOptions = PREVIOUS_OPTIONS[`${chapterBank.chapter}:${item.number}`];
        const garbledOptions =
          Boolean(previousOptions) && JSON.stringify(prior.optionsEn ?? []) === JSON.stringify(previousOptions);
        const sameOptions =
          JSON.stringify(prior.optionsEn ?? []) === JSON.stringify(item.optionsEn) &&
          JSON.stringify(prior.optionsUr ?? []) === JSON.stringify(item.optionsUr);
        const olderBiodiversity =
          (prior.syllabusTags ?? []).includes("ptb-9-biology-biodiversity") &&
          !(prior.syllabusTags ?? []).includes("adnan-bio9");
        if (
          !olderBiodiversity &&
          (sameOptions ||
            adnanRow ||
            garbledOptions ||
            Boolean(legacyStem && normalizeStem(prior.stemEn) === normalizeStem(legacyStem)) ||
            Boolean(previousStem && normalizeStem(prior.stemEn) === normalizeStem(previousStem)))
        ) {
          alreadyLoaded += 1;
          const tags = new Set([
            ...(prior.syllabusTags ?? []),
            "adnan-bio9",
            `adnan-bio9-ch${chapterBank.chapter}`,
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
          existingByStem.set(normalizeStem(item.stemEn), prior);
          existingByTag.set(tag, prior);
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
            syllabusTags: ["adnan-bio9", `adnan-bio9-ch${chapterBank.chapter}`, questionTag(chapterBank.chapter, item.number)],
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
