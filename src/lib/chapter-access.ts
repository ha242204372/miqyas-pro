import { eq } from "drizzle-orm";
import { db } from "@/db";
import { academyClasses, chapters, grades, subjects } from "@/db/schema";

export async function chapterOwner(chapterId: string) {
  const row = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        gradeId: grades.id,
        ownerInstituteId: grades.ownerInstituteId,
        archivedAt: academyClasses.archivedAt,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .leftJoin(academyClasses, eq(academyClasses.gradeId, grades.id))
      .where(eq(chapters.id, chapterId))
      .limit(1)
  )[0];
  return row ?? null;
}

/** Shared PTB chapters stay usable. Academy-owned chapters are limited to that academy and must not be archived. */
export async function chapterAllowedForInstitute(chapterId: string, instituteId: string) {
  const row = await chapterOwner(chapterId);
  if (!row) return false;
  if (!row.ownerInstituteId) return true;
  if (row.ownerInstituteId !== instituteId) return false;
  if (row.archivedAt) return false;
  return true;
}
