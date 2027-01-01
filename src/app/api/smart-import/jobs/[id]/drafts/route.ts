import { eq } from "drizzle-orm";
import { db } from "@/db";
import { importDrafts, importJobs } from "@/db/schema";
import { error, json, withImporter } from "@/lib/http";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Import job not found.", 404);
  const drafts = await db.select().from(importDrafts).where(eq(importDrafts.jobId, id));
  return json({ drafts });
}
