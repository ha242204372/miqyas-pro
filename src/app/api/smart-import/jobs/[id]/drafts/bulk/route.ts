import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { importDrafts, importJobs } from "@/db/schema";
import { error, json, readJson, withImporter, rejectBadUuid } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Import job not found.", 404);
  const parsed = await readJson<{ draftIds?: string[]; reviewStatus?: "approved" | "rejected" }>(request);
  if (parsed.response) return parsed.response;
  const draftIds = parsed.data.draftIds ?? [];
  const reviewStatus = parsed.data.reviewStatus;
  if (!draftIds.length || (reviewStatus !== "approved" && reviewStatus !== "rejected")) {
    return error("draftIds and reviewStatus are required.");
  }
  const updated = await db
    .update(importDrafts)
    .set({ reviewStatus, updatedAt: new Date() })
    .where(and(eq(importDrafts.jobId, id), inArray(importDrafts.id, draftIds)))
    .returning();
  return json({ drafts: updated });
}
