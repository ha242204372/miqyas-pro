import { eq } from "drizzle-orm";
import { db } from "@/db";
import { importFiles, importJobs, importPages } from "@/db/schema";
import { error, withImporter, rejectBadUuid } from "@/lib/http";
import { getObjectStore } from "@/lib/smart-import/object-store";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string; pageId: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id, pageId } = await ctx.params;
  const badId = rejectBadUuid(id, pageId);
  if (badId) return badId;
  const job = (await db.select().from(importJobs).where(eq(importJobs.id, id)).limit(1))[0];
  if (!job || job.instituteId !== auth.user.instituteId) return error("Import job not found.", 404);
  const page = (await db.select().from(importPages).where(eq(importPages.id, pageId)).limit(1))[0];
  if (!page?.imageStorageKey) return error("Page image not found.", 404);
  const file = (await db.select().from(importFiles).where(eq(importFiles.id, page.fileId)).limit(1))[0];
  if (!file || file.jobId !== job.id) return error("Page image not found.", 404);
  const bytes = await getObjectStore().get(page.imageStorageKey);
  const header = bytes.subarray(0, 12);
  const contentType =
    header[0] === 0xff && header[1] === 0xd8
      ? "image/jpeg"
      : header[0] === 0x89 && header[1] === 0x50
        ? "image/png"
        : header.subarray(0, 4).toString("ascii") === "RIFF"
          ? "image/webp"
          : "application/octet-stream";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, max-age=60",
    },
  });
}
