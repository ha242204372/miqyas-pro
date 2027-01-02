import { randomBytes } from "crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { academyClasses, chapters, curricula, grades, questions, subjects } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { isAcademyAdmin } from "@/lib/roles";

export const DEFAULT_CLASS_BOARD = "Punjab";
export const CLASS_LEVELS = ["9", "10", "11", "12", "custom"] as const;

export type AcademyClassInput = {
  label?: string;
  level?: string;
  customLevel?: string;
  board?: string;
};

function clip(value: string | undefined, max: number) {
  return (value ?? "").trim().slice(0, max);
}

export function normalizeClassFields(input: AcademyClassInput) {
  const label = clip(input.label, 80);
  const levelChoice = clip(input.level, 20).toLowerCase();
  const customLevel = clip(input.customLevel, 40);
  const board = clip(input.board, 80) || DEFAULT_CLASS_BOARD;

  if (label.length < 1) return { error: "Enter a class label." };
  let level = levelChoice;
  if (levelChoice === "custom") {
    if (!customLevel) return { error: "Enter a custom level." };
    level = customLevel;
  } else if (!["9", "10", "11", "12"].includes(levelChoice)) {
    return { error: "Choose level 9, 10, 11, 12, or custom." };
  }
  return { label, level, board };
}

export function canManageAcademyClasses(role: string) {
  return isAcademyAdmin(role);
}

async function ptbCurriculumId() {
  const row = (await db.select({ id: curricula.id }).from(curricula).where(eq(curricula.slug, "ptb")).limit(1))[0];
  if (!row) throw new Error("PTB curriculum is missing.");
  return row.id;
}

export async function listAcademyClasses(instituteId: string, includeArchived = false) {
  const rows = await db
    .select()
    .from(academyClasses)
    .where(
      includeArchived
        ? eq(academyClasses.instituteId, instituteId)
        : and(eq(academyClasses.instituteId, instituteId), isNull(academyClasses.archivedAt)),
    );
  return rows.sort((a, b) => a.label.localeCompare(b.label));
}

export async function questionCountForGrade(gradeId: string, instituteId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .where(and(eq(subjects.gradeId, gradeId), eq(questions.instituteId, instituteId)));
  return Number(row?.value ?? 0);
}

export async function createAcademyClass(user: SessionUser, input: AcademyClassInput) {
  if (!canManageAcademyClasses(user.role)) {
    return { error: "Only the academy admin can add a class.", status: 403 as const };
  }
  const fields = normalizeClassFields(input);
  if ("error" in fields) return { error: fields.error, status: 400 as const };

  const existing = (
    await db
      .select({ id: academyClasses.id })
      .from(academyClasses)
      .where(and(eq(academyClasses.instituteId, user.instituteId), eq(academyClasses.label, fields.label)))
      .limit(1)
  )[0];
  if (existing) return { error: "Your academy already has a class with that label.", status: 409 as const };

  const curriculumId = await ptbCurriculumId();
  const slug = `own-${randomBytes(6).toString("hex")}`;

  const created = await db.transaction(async (tx) => {
    const grade = (
      await tx
        .insert(grades)
        .values({
          curriculumId,
          slug,
          nameEn: fields.label,
          nameAr: fields.label,
          nameUr: fields.label,
          sortOrder: 100,
          ownerInstituteId: user.instituteId,
        })
        .returning()
    )[0];
    if (!grade) throw new Error("Grade insert failed");

    const subject = (
      await tx
        .insert(subjects)
        .values({
          gradeId: grade.id,
          slug: "imported",
          nameEn: "Imported questions",
          nameAr: "Imported questions",
          nameUr: "Imported questions",
        })
        .returning()
    )[0];
    if (!subject) throw new Error("Subject insert failed");

    await tx.insert(chapters).values({
      subjectId: subject.id,
      slug: "imported",
      nameEn: "Imported",
      nameAr: "Imported",
      nameUr: "Imported",
      sortOrder: 1,
    });

    const academyClass = (
      await tx
        .insert(academyClasses)
        .values({
          instituteId: user.instituteId,
          gradeId: grade.id,
          label: fields.label,
          level: fields.level,
          board: fields.board,
        })
        .returning()
    )[0];
    return academyClass;
  });

  return { academyClass: created };
}

async function ownedClass(user: SessionUser, id: string) {
  const row = (
    await db
      .select()
      .from(academyClasses)
      .where(and(eq(academyClasses.id, id), eq(academyClasses.instituteId, user.instituteId)))
      .limit(1)
  )[0];
  return row ?? null;
}

export async function renameAcademyClass(user: SessionUser, id: string, input: AcademyClassInput) {
  if (!canManageAcademyClasses(user.role)) {
    return { error: "Only the academy admin can rename a class.", status: 403 as const };
  }
  const current = await ownedClass(user, id);
  if (!current) return { error: "Class not found.", status: 404 as const };

  const fields = normalizeClassFields({
    label: input.label ?? current.label,
    level: input.level ?? (["9", "10", "11", "12"].includes(current.level) ? current.level : "custom"),
    customLevel: input.customLevel ?? (["9", "10", "11", "12"].includes(current.level) ? "" : current.level),
    board: input.board ?? current.board,
  });
  if ("error" in fields) return { error: fields.error, status: 400 as const };

  if (fields.label !== current.label) {
    const clash = (
      await db
        .select({ id: academyClasses.id })
        .from(academyClasses)
        .where(and(eq(academyClasses.instituteId, user.instituteId), eq(academyClasses.label, fields.label)))
        .limit(1)
    )[0];
    if (clash) return { error: "Your academy already has a class with that label.", status: 409 as const };
  }

  const updated = await db.transaction(async (tx) => {
    const academyClass = (
      await tx
        .update(academyClasses)
        .set({
          label: fields.label,
          level: fields.level,
          board: fields.board,
          updatedAt: new Date(),
        })
        .where(eq(academyClasses.id, current.id))
        .returning()
    )[0];
    await tx
      .update(grades)
      .set({ nameEn: fields.label, nameAr: fields.label, nameUr: fields.label })
      .where(eq(grades.id, current.gradeId));
    return academyClass;
  });

  return { academyClass: updated };
}

export async function archiveAcademyClass(user: SessionUser, id: string) {
  if (!canManageAcademyClasses(user.role)) {
    return { error: "Only the academy admin can archive a class.", status: 403 as const };
  }
  const current = await ownedClass(user, id);
  if (!current) return { error: "Class not found.", status: 404 as const };

  const questionsInClass = await questionCountForGrade(current.gradeId, user.instituteId);
  if (questionsInClass > 0) {
    const archived = (
      await db
        .update(academyClasses)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(eq(academyClasses.id, current.id))
        .returning()
    )[0];
    return { academyClass: archived, archived: true, deleted: false };
  }

  await db.transaction(async (tx) => {
    await tx.delete(academyClasses).where(eq(academyClasses.id, current.id));
    await tx.delete(grades).where(eq(grades.id, current.gradeId));
  });
  return { academyClass: current, archived: false, deleted: true };
}

export async function academyClassByGrade(gradeId: string) {
  return (await db.select().from(academyClasses).where(eq(academyClasses.gradeId, gradeId)).limit(1))[0] ?? null;
}
