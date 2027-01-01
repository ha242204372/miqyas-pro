import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { lessonPlans } from "@/db/schema";
import { error, json, withUser, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const existing = (
    await db
      .select()
      .from(lessonPlans)
      .where(and(eq(lessonPlans.id, id), eq(lessonPlans.instituteId, auth.user.instituteId)))
      .limit(1)
  )[0];
  if (!existing) return error("Lesson plan not found", 404);
  await db.delete(lessonPlans).where(eq(lessonPlans.id, id));
  return json({ ok: true });
}
