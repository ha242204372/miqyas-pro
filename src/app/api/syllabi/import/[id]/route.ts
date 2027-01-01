import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { syllabusProfiles, syllabusSchemes } from "@/db/schema";
import { error, json, readJson, withUser, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const existing = (
    await db
      .select()
      .from(syllabusSchemes)
      .where(and(eq(syllabusSchemes.id, id), eq(syllabusSchemes.instituteId, auth.user.instituteId)))
      .limit(1)
  )[0];
  if (!existing) return error("Scheme not found", 404);
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const updated = (
    await db
      .update(syllabusSchemes)
      .set({
        nameEn: body.nameEn ?? existing.nameEn,
        rowsJson: body.rowsJson ?? existing.rowsJson,
        updatedAt: new Date(),
      })
      .where(eq(syllabusSchemes.id, id))
      .returning()
  )[0];
  return json({ scheme: updated });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const existing = (
    await db
      .select()
      .from(syllabusSchemes)
      .where(and(eq(syllabusSchemes.id, id), eq(syllabusSchemes.instituteId, auth.user.instituteId)))
      .limit(1)
  )[0];
  if (!existing) return error("Scheme not found", 404);
  await db.delete(syllabusSchemes).where(eq(syllabusSchemes.id, id));
  if (existing.profileId) {
    await db.update(syllabusProfiles).set({ isActive: false }).where(eq(syllabusProfiles.id, existing.profileId));
  }
  return json({ ok: true });
}
