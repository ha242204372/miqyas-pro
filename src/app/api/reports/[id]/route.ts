import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questionReports } from "@/db/schema";
import { error, json, readJson, rejectBadUuid, withUser } from "@/lib/http";
import { canReviewReports } from "@/lib/roles";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canReviewReports(auth.user.role)) return error("Only the academy admin can review reports.", 403);
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;

  const existing = (
    await db
      .select()
      .from(questionReports)
      .where(and(eq(questionReports.id, id), eq(questionReports.instituteId, auth.user.instituteId)))
      .limit(1)
  )[0];
  if (!existing) return error("Not found.", 404);

  const parsed = await readJson<{ status?: string }>(request);
  if (parsed.response) return parsed.response;
  const status = parsed.data.status;
  if (status !== "fixed" && status !== "dismissed") return error("Status must be fixed or dismissed.");

  const updated = await db
    .update(questionReports)
    .set({
      status,
      resolvedAt: new Date(),
      resolvedBy: auth.user.id,
      updatedAt: new Date(),
    })
    .where(and(eq(questionReports.id, id), eq(questionReports.instituteId, auth.user.instituteId)))
    .returning();

  return json({ report: updated[0] });
}
