import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { importFiles, importJobs, importPages } from "@/db/schema";
import { error, json, withImporter, rejectBadUuid } from "@/lib/http";
import { runSmartImportJob } from "@/lib/smart-import/worker";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  let job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Import job not found.", 404);
  if (job.status === "queued") {
    void runSmartImportJob(job.id, `poll-${job.id}`);
    job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0] ?? job;
  }
  const files = await db.select().from(importFiles).where(eq(importFiles.jobId, id));
  const pages = files.length
    ? await db.select().from(importPages).where(inArray(importPages.fileId, files.map((file) => file.id)))
    : [];
  return json({ job, files, pages });
}
