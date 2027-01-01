import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { importFiles, importJobs } from "@/db/schema";
import { error, json, withImporter } from "@/lib/http";
import { getObjectStore } from "@/lib/smart-import/object-store";
import { runSmartImportWorkerOnce } from "@/lib/smart-import/worker";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const jobs = await db
    .select()
    .from(importJobs)
    .where(eq(importJobs.instituteId, auth.user.instituteId))
    .orderBy(desc(importJobs.createdAt))
    .limit(50);
  return json({ jobs });
}

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const form = await request.formData().catch(() => null);
  if (!form) return error("Send the import files as multipart form data.");
  const subjectId = String(form.get("subjectId") ?? "");
  const chapterId = String(form.get("chapterId") ?? "");
  const branchId = String(form.get("branchId") ?? "") || null;
  const files = form.getAll("files").filter((item): item is File => item instanceof File);
  if (!subjectId || !chapterId) return error("subjectId and chapterId are required.");
  if (!files.length) return error("Choose at least one file.");

  const job = (
    await db
      .insert(importJobs)
      .values({
        instituteId: auth.user.instituteId,
        branchId,
        createdBy: auth.user.id,
        subjectId,
        chapterId,
        status: "queued",
      })
      .returning()
  )[0];
  if (!job) return error("The import job could not be created.", 500);

  const store = getObjectStore();
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const storageKey = `${job.id}/${sha256}-${file.name.replace(/[/\\]/g, "_")}`;
    await store.put(storageKey, bytes);
    await db.insert(importFiles).values({
      jobId: job.id,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      byteSize: file.size,
      storageKey,
      sha256,
    });
  }

  await runSmartImportWorkerOnce(`api-${job.id}`);
  const saved = (await db.select().from(importJobs).where(eq(importJobs.id, job.id)).limit(1))[0];
  return json({ job: saved }, 201);
}
