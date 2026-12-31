import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { chapters, curricula, grades, questionTypes, subjectQuestionTypes, subjects } from "./schema";
import { PTB_CLASS9_CHAPTER_MINIMUMS, PTB_CLASS9_EXTRA_SUBJECTS, neutralChapterTitle } from "../lib/ptb-class9-catalog";

type Db = ReturnType<typeof drizzle>;

export async function seedPtbClass9Catalog(db: Db) {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!curriculum) return;
  const grade = (
    await db
      .select()
      .from(grades)
      .where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, "9")))
      .limit(1)
  )[0];
  if (!grade) return;

  for (const subjectSeed of PTB_CLASS9_EXTRA_SUBJECTS) {
    const existing = (
      await db
        .select()
        .from(subjects)
        .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, subjectSeed.slug)))
        .limit(1)
    )[0];
    if (!existing) {
      await db.insert(subjects).values({
        gradeId: grade.id,
        slug: subjectSeed.slug,
        nameEn: subjectSeed.nameEn,
        nameAr: subjectSeed.nameAr,
        nameUr: subjectSeed.nameUr,
      });
    }
  }

  const mcq = (await db.select().from(questionTypes).where(eq(questionTypes.code, "mcq")).limit(1))[0];
  const gradeSubjects = await db.select().from(subjects).where(eq(subjects.gradeId, grade.id));
  for (const subject of gradeSubjects) {
    const minimum = PTB_CLASS9_CHAPTER_MINIMUMS[subject.slug];
    if (!minimum) continue;
    const existingChapters = await db.select().from(chapters).where(eq(chapters.subjectId, subject.id));
    const orders = new Set(existingChapters.map((chapter) => chapter.sortOrder));
    for (let number = 1; number <= minimum; number += 1) {
      const namedForNumber = existingChapters.some(
        (chapter) => chapter.sortOrder === number && !/^chapter-\d+(?:-n)?$/.test(chapter.slug),
      );
      if (orders.has(number) || namedForNumber) continue;
      const title = neutralChapterTitle(number);
      const slugTaken = existingChapters.some((chapter) => chapter.slug === title.slug);
      await db.insert(chapters).values({
        subjectId: subject.id,
        slug: slugTaken ? `chapter-${number}-n` : title.slug,
        nameEn: title.nameEn,
        nameAr: title.nameAr,
        nameUr: title.nameUr,
        sortOrder: number,
      });
    }
    if (mcq) {
      const link = (
        await db
          .select()
          .from(subjectQuestionTypes)
          .where(and(eq(subjectQuestionTypes.subjectId, subject.id), eq(subjectQuestionTypes.questionTypeId, mcq.id)))
          .limit(1)
      )[0];
      if (!link) {
        await db.insert(subjectQuestionTypes).values({ subjectId: subject.id, questionTypeId: mcq.id });
      }
    }
  }
}
