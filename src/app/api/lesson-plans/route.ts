import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { lessonPlans } from "@/db/schema";
import { error, json, readJson, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const rows = await db
    .select()
    .from(lessonPlans)
    .where(eq(lessonPlans.instituteId, auth.user.instituteId))
    .orderBy(desc(lessonPlans.createdAt));
  return json({ plans: rows });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (auth.user.role === "student") return error("Students cannot create lesson plans", 403);
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.title) return error("Title is required");
  const inserted = await db
    .insert(lessonPlans)
    .values({
      instituteId: auth.user.instituteId,
      createdBy: auth.user.id,
      curriculumId: body.curriculumId ?? null,
      chapterId: body.chapterId ?? null,
      sloId: body.sloId ?? null,
      title: String(body.title),
      objectives: String(body.objectives ?? ""),
      activities: String(body.activities ?? ""),
      assessment: String(body.assessment ?? ""),
      homework: String(body.homework ?? ""),
    })
    .returning();
  return json({ plan: inserted[0] }, 201);
}
