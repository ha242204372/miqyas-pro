import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { chapters, importBatches, importFiles, subjects, users } from "@/db/schema";
import { batchRemovalBlock } from "@/lib/import-batch";
import { importSourceOf } from "@/lib/import-source";

export async function listSmartImportHistory(instituteId: string, limit = 50) {
  const rows = await db
    .select({
      id: importBatches.id,
      fileName: importBatches.fileName,
      jobId: importBatches.jobId,
      rowCount: importBatches.rowCount,
      updatedCount: importBatches.updatedCount,
      createdAt: importBatches.createdAt,
      removedAt: importBatches.removedAt,
      subjectName: subjects.nameEn,
      chapterName: chapters.nameEn,
      chapterNumber: chapters.sortOrder,
      createdByName: users.fullName,
    })
    .from(importBatches)
    .innerJoin(subjects, eq(importBatches.subjectId, subjects.id))
    .innerJoin(chapters, eq(importBatches.chapterId, chapters.id))
    .innerJoin(users, eq(importBatches.createdBy, users.id))
    .where(eq(importBatches.instituteId, instituteId))
    .orderBy(desc(importBatches.createdAt))
    .limit(limit);

  const jobIds = rows.map((row) => row.jobId).filter((id): id is string => Boolean(id));
  const files = jobIds.length
    ? await db.select().from(importFiles).where(inArray(importFiles.jobId, jobIds))
    : [];
  const filesByJob = new Map<string, typeof files>();
  for (const file of files) {
    const list = filesByJob.get(file.jobId) ?? [];
    list.push(file);
    filesByJob.set(file.jobId, list);
  }

  const visible = rows.filter((row) => row.rowCount + row.updatedCount > 0);
  return Promise.all(
    visible.map(async (row) => {
      const jobFiles = row.jobId ? filesByJob.get(row.jobId) ?? [] : [];
      const first = jobFiles[0];
      const fileName = first?.fileName ?? row.fileName;
      const blockedReason = row.removedAt ? null : await batchRemovalBlock(row.id);
      return {
        id: row.id,
        fileName,
        format: importSourceOf(fileName, first?.mimeType),
        subject: `${row.subjectName} · Ch ${row.chapterNumber || ""} ${row.chapterName}`.replace(/\s+/g, " ").trim(),
        inserted: row.rowCount,
        updated: row.updatedCount,
        who: row.createdByName,
        when: row.createdAt.toISOString(),
        status: row.removedAt ? "removed" : blockedReason ? "blocked" : "saved",
        reason: blockedReason,
      };
    }),
  );
}
