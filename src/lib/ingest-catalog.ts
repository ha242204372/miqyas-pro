import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, subjects } from "@/db/schema";
import { seedTagPrefixForProfile, seedTagPrefixForSubject } from "@/lib/ingest-source-tag";

export async function resolveCatalogNode(input: {
  curriculumId: string;
  gradeId: string;
  subjectId: string;
  chapterId: string;
}) {
  const node = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        gradeId: grades.id,
        curriculumId: curricula.id,
        curriculumSlug: curricula.slug,
        gradeSlug: grades.slug,
        subjectSlug: subjects.slug,
        chapterNumber: chapters.sortOrder,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
      .where(eq(chapters.id, input.chapterId))
      .limit(1)
  )[0];
  if (
    !node ||
    node.subjectId !== input.subjectId ||
    node.gradeId !== input.gradeId ||
    node.curriculumId !== input.curriculumId
  ) {
    return null;
  }
  return node;
}

export async function loadIngestSourceContext(chapterId: string, profile?: string | null) {
  if (!chapterId) {
    return { prefix: null as string | null, chapterNumber: 0 };
  }
  const node = (
    await db
      .select({
        curriculumSlug: curricula.slug,
        gradeSlug: grades.slug,
        subjectSlug: subjects.slug,
        chapterNumber: chapters.sortOrder,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
      .where(eq(chapters.id, chapterId))
      .limit(1)
  )[0];
  if (!node || node.curriculumSlug !== "ptb" || node.gradeSlug !== "9") {
    return { prefix: null as string | null, chapterNumber: node?.chapterNumber ?? 0 };
  }
  return {
    prefix: seedTagPrefixForSubject(node.subjectSlug) ?? seedTagPrefixForProfile(profile),
    chapterNumber: node.chapterNumber,
  };
}

export function headerTextFromExtracted(text: string, limit = 40) {
  return text
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, limit)
    .join("\n");
}
