import { and, count, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { academyClasses, chapters, curricula, grades, questions, subjects } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { loadQuestionViewer, visibleQuestionsFilter } from "@/lib/question-visibility";

export async function loadClassShelf(user: SessionUser | null) {
  const viewer = await loadQuestionViewer(user);
  const visible = visibleQuestionsFilter(viewer);

  const gradeRows = await db
    .select({
      gradeId: grades.id,
      gradeSlug: grades.slug,
      gradeName: grades.nameEn,
      ownerInstituteId: grades.ownerInstituteId,
      curriculumId: curricula.id,
      curriculumSlug: curricula.slug,
      curriculumName: curricula.nameEn,
      sortOrder: grades.sortOrder,
      academyClassId: academyClasses.id,
      academyBoard: academyClasses.board,
      academyLevel: academyClasses.level,
      archivedAt: academyClasses.archivedAt,
    })
    .from(grades)
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .leftJoin(academyClasses, eq(academyClasses.gradeId, grades.id))
    .where(
      user
        ? or(isNull(grades.ownerInstituteId), eq(grades.ownerInstituteId, user.instituteId))
        : isNull(grades.ownerInstituteId),
    );

  const countRows = await db
    .select({
      gradeId: grades.id,
      subjectId: subjects.id,
      subjectName: subjects.nameEn,
      value: count(),
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .where(visible)
    .groupBy(grades.id, subjects.id, subjects.nameEn);

  const subjectRows = await db
    .select({
      gradeId: subjects.gradeId,
      subjectId: subjects.id,
      subjectName: subjects.nameEn,
    })
    .from(subjects);

  return gradeRows
    .filter((grade) => !grade.archivedAt)
    .sort((a, b) => a.curriculumSlug.localeCompare(b.curriculumSlug) || a.sortOrder - b.sortOrder)
    .map((grade) => {
      const subjectsForGrade = subjectRows.filter((row) => row.gradeId === grade.gradeId);
      const counts = subjectsForGrade.map((subject) => ({
        id: subject.subjectId,
        name: subject.subjectName,
        questions: countRows.find((row) => row.gradeId === grade.gradeId && row.subjectId === subject.subjectId)?.value ?? 0,
      }));
      const total = counts.reduce((sum, row) => sum + Number(row.questions), 0);
      const own = Boolean(grade.ownerInstituteId);
      const coming = !own && total === 0;
      return {
        id: grade.gradeId,
        slug: grade.gradeSlug,
        name: grade.gradeName,
        curriculumId: grade.curriculumId,
        curriculumSlug: grade.curriculumSlug,
        board: grade.academyBoard ?? grade.curriculumName,
        own,
        academyClassId: grade.academyClassId,
        level: grade.academyLevel,
        coming,
        selectable: total > 0,
        questions: total,
        subjects: counts,
      };
    });
}

export async function chapterQuestionCount(chapterId: string, user: SessionUser | null) {
  const viewer = await loadQuestionViewer(user);
  const [row] = await db
    .select({ value: count() })
    .from(questions)
    .where(and(eq(questions.chapterId, chapterId), visibleQuestionsFilter(viewer)));
  return row?.value ?? 0;
}
