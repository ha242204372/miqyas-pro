import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { curricula, learningOutcomes, questions, syllabusProfiles } from "@/db/schema";
import { error, json, readJson, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const profiles = await db
    .select({
      profile: syllabusProfiles,
      curriculumName: curricula.nameEn,
    })
    .from(syllabusProfiles)
    .innerJoin(curricula, eq(syllabusProfiles.curriculumId, curricula.id))
    .orderBy(desc(syllabusProfiles.createdAt));
  const activeProfiles = profiles.filter((row) => row.profile.isActive);
  const slos = await db.select().from(learningOutcomes);
  return json({
    profiles: activeProfiles.map((row) => ({
      ...row.profile,
      curriculumName: row.curriculumName,
    })),
    slos,
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.curriculumId || !body.slug || !body.nameEn) {
    return error("curriculumId, slug and nameEn are required");
  }
  let rules = body.rulesJson ?? {};
  if (typeof body.rulesText === "string" && body.rulesText.trim()) {
    try {
      rules = JSON.parse(body.rulesText);
    } catch {
      const counts = { mcq: 0, short: 0, long: 0 };
      for (const line of body.rulesText.split(/\n/)) {
        const mcq = line.match(/mcq[^0-9]*(\d+)/i);
        const short = line.match(/short[^0-9]*(\d+)/i);
        const long = line.match(/long[^0-9]*(\d+)/i);
        if (mcq) counts.mcq = Number(mcq[1]);
        if (short) counts.short = Number(short[1]);
        if (long) counts.long = Number(long[1]);
      }
      rules = { counts, includedSloCodes: [], excludedSloCodes: [], chapterWeightages: {} };
    }
  }

  const existing = await db
    .select()
    .from(syllabusProfiles)
    .where(eq(syllabusProfiles.slug, body.slug))
    .limit(1);
  const values = {
    curriculumId: body.curriculumId,
    slug: body.slug,
    nameEn: body.nameEn,
    nameAr: body.nameAr || body.nameEn,
    nameUr: body.nameUr || body.nameEn,
    academicYear: body.academicYear || "2026",
    profileType: body.profileType || "alp",
    descriptionEn: body.descriptionEn || body.rulesText || null,
    rulesJson: rules,
    isActive: true,
  };
  const saved = existing[0]
    ? (
        await db
          .update(syllabusProfiles)
          .set(values)
          .where(eq(syllabusProfiles.id, existing[0].id))
          .returning()
      )[0]
    : (await db.insert(syllabusProfiles).values(values).returning())[0];

  if (body.batchTag) {
    const tagged = await db.select().from(questions).where(eq(questions.curriculumId, body.curriculumId));
    for (const q of tagged) {
      const tags = Array.from(new Set([...(q.syllabusTags ?? []), body.slug]));
      await db.update(questions).set({ syllabusTags: tags }).where(eq(questions.id, q.id));
    }
  }

  return json({ profile: saved }, existing[0] ? 200 : 201);
}
