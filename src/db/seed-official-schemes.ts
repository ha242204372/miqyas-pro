import { and, eq } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { OFFICIAL_PRESETS } from "../data/official-pk-schemes";
import {
  chapters,
  curricula,
  grades,
  subjects,
  syllabusProfiles,
  syllabusSchemes,
} from "./schema";

type Db = ReturnType<typeof drizzle>;

function slugify(value: string) {
  return (value || "chapter")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

async function ensureSubject(db: Db, curriculumSlug: string, gradeSlug: string, subjectSlug: string, subjectName: string) {
  const curriculum = (await db.select().from(curricula).where(eq(curricula.slug, curriculumSlug)).limit(1))[0];
  if (!curriculum) return null;
  let grade = (
    await db
      .select()
      .from(grades)
      .where(and(eq(grades.curriculumId, curriculum.id), eq(grades.slug, gradeSlug)))
      .limit(1)
  )[0];
  if (!grade) {
    grade = (
      await db
        .insert(grades)
        .values({
          curriculumId: curriculum.id,
          slug: gradeSlug,
          nameEn: gradeSlug === "10" ? "Class 10" : gradeSlug === "11" ? "Class 11" : gradeSlug === "12" ? "Class 12" : `Class ${gradeSlug}`,
          nameAr: gradeSlug === "10" ? "الصف العاشر" : gradeSlug === "11" ? "الصف الحادي عشر" : gradeSlug === "12" ? "الصف الثاني عشر" : `الصف ${gradeSlug}`,
          nameUr: gradeSlug === "10" ? "جماعت دہم" : gradeSlug === "11" ? "جماعت یازدہم" : gradeSlug === "12" ? "جماعت دوازدہم" : `جماعت ${gradeSlug}`,
          sortOrder: Number(gradeSlug) || 0,
        })
        .returning()
    )[0];
  }
  let subject = (
    await db
      .select()
      .from(subjects)
      .where(and(eq(subjects.gradeId, grade.id), eq(subjects.slug, subjectSlug)))
      .limit(1)
  )[0];
  if (!subject) {
    subject = (
      await db
        .insert(subjects)
        .values({
          gradeId: grade.id,
          slug: subjectSlug,
          nameEn: subjectName,
          nameAr: subjectName,
          nameUr: subjectName,
        })
        .returning()
    )[0];
  } else if (subject.nameEn === subject.slug || subject.nameEn === subject.slug.replace(/-/g, " ")) {
    await db.update(subjects).set({ nameEn: subjectName }).where(eq(subjects.id, subject.id));
    subject = { ...subject, nameEn: subjectName };
  }
  return { curriculum, grade, subject };
}

export async function seedOfficialSchemes(db: Db, instituteId: string) {
  for (const preset of OFFICIAL_PRESETS) {
    const node = await ensureSubject(
      db,
      preset.curriculumSlug,
      preset.gradeSlug,
      preset.subjectSlug,
      preset.subjectSlug
        .split("-")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
    );
    if (!node) continue;

    for (const chapter of preset.chapters) {
      const slug = slugify(chapter.title) || `chapter-${chapter.chapterNo}`;
      const existing = (
        await db
          .select()
          .from(chapters)
          .where(and(eq(chapters.subjectId, node.subject.id), eq(chapters.slug, slug)))
          .limit(1)
      )[0];
      if (!existing) {
        await db.insert(chapters).values({
          subjectId: node.subject.id,
          slug,
          nameEn: chapter.title,
          nameAr: chapter.title,
          nameUr: chapter.title,
          sortOrder: chapter.chapterNo,
        });
      }
    }

    const totals = preset.pairingRows.reduce(
      (acc, row) => ({
        mcq: acc.mcq + row.mcq,
        short: acc.short + row.short,
        long: acc.long + (row.longSlot ? 1 : 0),
      }),
      { mcq: 0, short: 0, long: 0 },
    );
    const profileValues = {
      curriculumId: node.curriculum.id,
      slug: preset.id,
      nameEn: preset.name,
      nameAr: preset.name,
      nameUr: preset.name,
      academicYear: preset.academicYear,
      profileType: (preset.pairingRows.length ? "pairing_scheme" : "alp") as "pairing_scheme" | "alp",
      descriptionEn: `${preset.notification} · ${preset.sourceUrl}`,
      rulesJson: {
        counts: totals,
        smartRows: preset.smartRows,
        pairingRows: preset.pairingRows,
        sourceUrl: preset.sourceUrl,
        notification: preset.notification,
        notes: preset.notes,
        totalMarks: preset.totalMarks,
        includedSloCodes: [],
        excludedSloCodes: [],
        chapterWeightages: {},
      },
      isActive: true,
    };
    const existingProfile = (
      await db.select().from(syllabusProfiles).where(eq(syllabusProfiles.slug, preset.id)).limit(1)
    )[0];
    const profile = existingProfile
      ? (
          await db
            .update(syllabusProfiles)
            .set(profileValues)
            .where(eq(syllabusProfiles.id, existingProfile.id))
            .returning()
        )[0]
      : (await db.insert(syllabusProfiles).values(profileValues).returning())[0];

    const schemeValues = {
      instituteId,
      curriculumId: node.curriculum.id,
      subjectId: node.subject.id,
      profileId: profile.id,
      slug: preset.id,
      nameEn: preset.name,
      kind: preset.smartRows.length && preset.pairingRows.length ? "combined" : preset.pairingRows.length ? "pairing_scheme" : "smart_syllabus",
      academicYear: preset.academicYear,
      source: "official-preset",
      rowsJson: [...preset.smartRows, ...preset.pairingRows] as unknown as Record<string, unknown>[],
      updatedAt: new Date(),
    };
    const existingScheme = (
      await db
        .select()
        .from(syllabusSchemes)
        .where(and(eq(syllabusSchemes.instituteId, instituteId), eq(syllabusSchemes.slug, preset.id)))
        .limit(1)
    )[0];
    if (!existingScheme) await db.insert(syllabusSchemes).values(schemeValues);
    else await db.update(syllabusSchemes).set(schemeValues).where(eq(syllabusSchemes.id, existingScheme.id));
  }
}
