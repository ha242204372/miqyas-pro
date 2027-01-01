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
  let value = stem
    .toLowerCase()
    .replace(/\$[^$]*\$/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (value.startsWith("the ")) value = value.slice(4);
  return value || stem.trim();
}

function stemKey(chapterId: string, stem: string) {
  return `${chapterId}::${normalizeStem(stem)}`;
}

function questionTag(chapter: number, number: number) {
  return `adnan-chemtech9-ch${chapter}-q${number}`;
}

function isChemistryTechAdnan(tags: string[] | null | undefined) {
  return (tags ?? []).some((tag) => tag === "adnan-chemtech9" || tag.startsWith("adnan-chemtech9-"));
}

function hasRealEnglish(item: AdnanQuestion) {
  const stem = item.stemEn.trim();
  return Boolean(stem) && !/[\u0600-\u06FF]/.test(stem);
}

function storedStem(item: AdnanQuestion) {
  // stem_en is required and unique per chapter, so a Urdu-only row keeps the Urdu stem there.
  return hasRealEnglish(item) ? item.stemEn.trim() : item.stemUr.trim();
}

function storedOptionsEn(item: AdnanQuestion) {
  return hasRealEnglish(item) ? item.optionsEn : null;
}

export async function seedChemistryTechAdnan(db: Db) {
  const bank = JSON.parse(
    readFileSync(path.join(process.cwd(), "src/db/data/chemistry-tech-9-adnan.json"), "utf8"),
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
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, "chemistry-tech")))
      .limit(1)
  )[0];
  if (!subject) throw new Error("PTB Class 9 Chemistry-Tech missing");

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
    const stable = tags.find((tag) => /^adnan-chemtech9-ch\d+-q\d+$/.test(tag));
    if (!stable || bankTags.has(stable) || !isChemistryTechAdnan(tags)) continue;
    const result = await deleteSeedQuestions(db, [row.id], "chemistry-tech stale bank tag");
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
      throw new Error(`Class 9 Chemistry-Tech chapter ${chapterBank.chapter} (${chapterBank.slug}) missing`);
    }
    if (chapterBank.questions.length !== chapterBank.count) {
      throw new Error(
        `Chapter ${chapterBank.chapter} bank has ${chapterBank.questions.length} questions, expected ${chapterBank.count}`,
      );
    }

    for (const item of chapterBank.questions) {
      const letterIndex = LETTERS.indexOf(item.answer);
      if (letterIndex < 0 || item.optionsEn.length !== 4 || item.optionsUr.length !== 4) {
        throw new Error(`Bad question ch${chapterBank.chapter} #${item.number}`);
      }
      if (new Set(item.optionsUr.map((opt) => opt.trim())).size < 4 || item.optionsUr.some((opt) => !opt.trim())) {
        throw new Error(`Incomplete or identical Urdu options ch${chapterBank.chapter} #${item.number}`);
      }
      const stemEn = storedStem(item);
      const optionsEn = storedOptionsEn(item);
      if (!stemEn || !item.stemUr.trim()) {
        throw new Error(`Missing stem ch${chapterBank.chapter} #${item.number}`);
      }
      if (optionsEn && (new Set(optionsEn.map((opt) => opt.trim())).size < 4 || optionsEn.some((opt) => !opt.trim()))) {
        throw new Error(`Incomplete or identical options ch${chapterBank.chapter} #${item.number}`);
      }
      const answerKeyEn = optionsEn ? optionsEn[letterIndex] : null;

      const tag = questionTag(chapterBank.chapter, item.number);
      const tagged = existingByTag.get(tag);
      const stemMatch = existingByStem.get(stemKey(chapter.id, stemEn));
      const stemOwnedByOther =
        !!stemMatch &&
        (stemMatch.syllabusTags ?? []).some(
          (value) => /^adnan-chemtech9-ch\d+-q\d+$/.test(value) && value !== tag,
        );
      const prior = tagged ?? (stemOwnedByOther ? undefined : stemMatch);
      const correct = letterIndex as 0 | 1 | 2 | 3;
      if (prior) {
        updated += 1;
        if (!tagged && !isChemistryTechAdnan(prior.syllabusTags)) matchedExisting += 1;
        const tags = new Set([
          ...(prior.syllabusTags ?? []).filter((value) => !value.startsWith("adnan-chemtech9")),
          "adnan-chemtech9",
          `adnan-chemtech9-ch${chapterBank.chapter}`,
          tag,
        ]);
        await db
          .update(questions)
          .set({
            chapterId: chapter.id,
            questionTypeId: await questionTypeId("mcq"),
            syllabusTags: [...tags],
            stemEn,
            stemUr: item.stemUr,
            optionsEn,
            optionsUr: item.optionsUr,
            correctOptionIndex: correct,
            answerKeyEn,
            answerKeyUr: item.optionsUr[correct],
            boardTag: "PTB",
          })
          .where(eq(questions.id, prior.id));
        const answerUpdate = await db
          .update(questionAnswers)
          .set({
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn,
            answerKeyUr: item.optionsUr[correct],
          })
          .where(eq(questionAnswers.questionId, prior.id))
          .returning({ id: questionAnswers.id });
        if (!answerUpdate.length) {
          await db.insert(questionAnswers).values({
            questionId: prior.id,
            correctOptionIndex: correct,
            correctOptionLetter: item.answer,
            answerKeyEn,
            answerKeyUr: item.optionsUr[correct],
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
            stemUr: item.stemUr,
            optionsEn,
            optionsUr: item.optionsUr,
            correctOptionIndex: correct,
            answerKeyEn,
            answerKeyUr: item.optionsUr[correct],
            explanationEn: `Answer key ${item.answer} from Adnan Sheeraz Test System, Class 9 Chemistry-Tech chapter ${chapterBank.chapter}, question ${item.number}.`,
            boardTag: "PTB",
            isCustom: false,
            syllabusTags: ["adnan-chemtech9", `adnan-chemtech9-ch${chapterBank.chapter}`, tag],
            smartSyllabusStatus: "included",
            smartSyllabus2027: true,
          })
          .returning()
      )[0];
      await db.insert(questionAnswers).values({
        questionId: row.id,
        correctOptionIndex: correct,
        correctOptionLetter: item.answer,
        answerKeyEn,
        answerKeyUr: item.optionsUr[correct],
        explanationEn: `Answer key ${item.answer} from the chapter PDF.`,
      });
      existingByStem.set(stemKey(chapter.id, stemEn), row);
      existingByTag.set(tag, row);
      existingSubject.push(row);
      inserted += 1;
    }
  }

  console.log(
    `Adnan Chemistry-Tech bank: inserted ${inserted}, updated ${updated}, matched existing ${matchedExisting}, removed ${removed}.`,
  );
  return { inserted, updated, matchedExisting, removed };
}
