import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, importFiles, importJobs } from "@/db/schema";
import { error, json, withImporter } from "@/lib/http";
import { getObjectStore } from "@/lib/smart-import/object-store";
import { runSmartImportJob } from "@/lib/smart-import/worker";

export const runtime = "nodejs";

const MAX_FILES = 10;
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_SHEET_BYTES = 10 * 1024 * 1024;

function isSheet(file: File) {
  const name = file.name.toLowerCase();
  return name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv") || file.type.includes("sheet") || file.type.includes("csv") || file.type.includes("excel");
}

function accepted(file: File) {
  const name = file.name.toLowerCase();
  return (
    name.endsWith(".pdf") ||
    name.endsWith(".docx") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    name.endsWith(".csv") ||
    /\.(png|jpe?g|webp)$/.test(name) ||
    file.type.includes("pdf") ||
    file.type.includes("wordprocessingml") ||
    file.type.includes("sheet") ||
    file.type.includes("csv") ||
    file.type.startsWith("image/")
  );
}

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
  if (files.length > MAX_FILES) return error("Upload up to 10 files at once.");

  const chapter = (await db.select().from(chapters).where(eq(chapters.id, chapterId)).limit(1))[0];
  if (!chapter || chapter.subjectId !== subjectId) return error("Choose a chapter that belongs to the selected subject.");

  for (const file of files) {
    if (!accepted(file)) return error(`${file.name} is not supported. Use PDF, Word, Excel, CSV, JPG, PNG or WebP.`);
    const limit = isSheet(file) ? MAX_SHEET_BYTES : MAX_BYTES;
    if (file.size > limit) {
      return error(`${file.name} is bigger than ${isSheet(file) ? "10" : "20"} MB. Split the file or compress it.`);
    }
  }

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

  void runSmartImportJob(job.id, `api-${job.id}`);
  return json({ job }, 201);
}
