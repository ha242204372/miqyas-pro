import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  chapters,
  curricula,
  grades,
  questions,
  subjects,
  syllabusProfiles,
  syllabusSchemes,
} from "@/db/schema";
import { error, json, readJson, withUser } from "@/lib/http";
import { pairingTotals, type PairingRow, type SmartRow } from "@/lib/syllabus-parser";

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

async function resolveSubject(curriculumId: string, subjectId?: string | null) {
  if (subjectId) {
    return (await db.select().from(subjects).where(eq(subjects.id, subjectId)).limit(1))[0];
  }
  const grade = (await db.select().from(grades).where(eq(grades.curriculumId, curriculumId)).limit(1))[0];
  if (!grade) return null;
  return (await db.select().from(subjects).where(eq(subjects.gradeId, grade.id)).limit(1))[0];
}

async function matchChapter(subjectId: string, title: string, chapterNo: number) {
  const rows = await db.select().from(chapters).where(eq(chapters.subjectId, subjectId));
  const needle = title.toLowerCase();
  return (
    rows.find((ch) => ch.nameEn.toLowerCase() === needle) ||
    rows.find((ch) => needle.includes(ch.nameEn.toLowerCase()) || ch.nameEn.toLowerCase().includes(needle)) ||
    rows[chapterNo - 1] ||
    null
  );
}

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const schemes = await db
    .select()
    .from(syllabusSchemes)
    .where(eq(syllabusSchemes.instituteId, auth.user.instituteId));
  return json({ schemes });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.curriculumId || !body.nameEn) return error("curriculumId and nameEn are required");

  const smartRows = (body.smartRows ?? []) as SmartRow[];
  const pairingRows = (body.pairingRows ?? []) as PairingRow[];
  if (!smartRows.length && !pairingRows.length && !body.notes) {
    return error("Add at least one preview row before saving");
  }

  const curriculum = (
    await db.select().from(curricula).where(eq(curricula.id, body.curriculumId)).limit(1)
  )[0];
  if (!curriculum) return error("Curriculum not found", 404);

  const subject = await resolveSubject(body.curriculumId, body.subjectId);
  const existingByName = (
    await db
      .select()
      .from(syllabusSchemes)
      .where(and(eq(syllabusSchemes.instituteId, auth.user.instituteId), eq(syllabusSchemes.nameEn, body.nameEn)))
      .limit(1)
  )[0];
  const slug = body.slug || existingByName?.slug || slugify(`${body.nameEn}-${body.academicYear || "2027"}`);
  const totals = pairingTotals(pairingRows);
  const kind = smartRows.length && pairingRows.length ? "combined" : pairingRows.length ? "pairing_scheme" : "smart_syllabus";
  const profileType = pairingRows.length ? "pairing_scheme" : "alp";

  const chapterWeightages: Record<string, number> = {};
  for (const row of pairingRows) {
    chapterWeightages[slugify(row.chapterTitle)] = row.marks;
  }

  const profileValues = {
    curriculumId: body.curriculumId,
    slug,
    nameEn: body.nameEn,
    nameAr: body.nameEn,
    nameUr: body.nameEn,
    academicYear: body.academicYear || "2027",
    profileType: profileType as "pairing_scheme" | "alp",
      descriptionEn: body.notes || `${kind} imported from ${body.source || "upload"}`,
    rulesJson: {
      counts: { mcq: totals.mcq, short: totals.short, long: totals.long },
      chapterWeightages,
      smartRows,
      pairingRows,
      sourceUrl: body.sourceUrl ?? null,
      notification: body.notification ?? null,
      notes: body.notes ?? null,
      totalMarks: body.totalMarks ?? null,
      includedSloCodes: [],
      excludedSloCodes: [],
    },
    isActive: true,
  };

  const existingProfile = (
    await db.select().from(syllabusProfiles).where(eq(syllabusProfiles.slug, slug)).limit(1)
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

  let chaptersSaved = 0;
  let questionsTagged = 0;
  if (subject) {
    for (const row of smartRows) {
      const chapter = await matchChapter(subject.id, row.chapterTitle, row.chapterNo);
      if (!chapter) continue;
      await db
        .update(chapters)
        .set({ smartSyllabusStatus: row.status })
        .where(eq(chapters.id, chapter.id));
      chaptersSaved += 1;
      const chapterQuestions = await db.select().from(questions).where(eq(questions.chapterId, chapter.id));
      for (const q of chapterQuestions) {
        const tags = Array.from(new Set([...(q.syllabusTags ?? []), slug, "smart_syllabus_2027"]));
        await db
          .update(questions)
          .set({
            syllabusTags: tags,
            smartSyllabusStatus: row.status,
            smartSyllabus2027: true,
          })
          .where(eq(questions.id, q.id));
        questionsTagged += 1;
      }
    }
    for (const row of pairingRows) {
      const chapter = await matchChapter(subject.id, row.chapterTitle, row.chapterNo);
      if (!chapter) continue;
      if (!smartRows.length) chaptersSaved += 1;
      const chapterQuestions = await db.select().from(questions).where(eq(questions.chapterId, chapter.id));
      for (const q of chapterQuestions) {
        const tags = Array.from(new Set([...(q.syllabusTags ?? []), slug]));
        await db.update(questions).set({ syllabusTags: tags }).where(eq(questions.id, q.id));
        questionsTagged += 1;
      }
    }
  }

  const schemeValues = {
    instituteId: auth.user.instituteId,
    curriculumId: body.curriculumId,
    subjectId: subject?.id ?? null,
    profileId: profile.id,
    slug,
    nameEn: body.nameEn,
    kind,
    academicYear: body.academicYear || "2027",
    source: body.source || "manual",
    rowsJson: [...smartRows, ...pairingRows] as unknown as Record<string, unknown>[],
    updatedAt: new Date(),
  };
  const existingScheme = (
    await db
      .select()
      .from(syllabusSchemes)
      .where(and(eq(syllabusSchemes.instituteId, auth.user.instituteId), eq(syllabusSchemes.slug, slug)))
      .limit(1)
  )[0];
  const scheme = existingScheme
    ? (
        await db
          .update(syllabusSchemes)
          .set(schemeValues)
          .where(eq(syllabusSchemes.id, existingScheme.id))
          .returning()
      )[0]
    : (await db.insert(syllabusSchemes).values(schemeValues).returning())[0];

  return json({
    scheme,
    profile,
    chaptersSaved,
    questionsTagged,
    message: `${chaptersSaved} chapters saved, ${questionsTagged} questions tagged`,
  });
}
