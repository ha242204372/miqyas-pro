import { db } from "@/db";
import { error, json, readJson, withUser } from "@/lib/http";
import { resolveCatalogNode } from "@/lib/ingest-catalog";
import { ingestBankMetadata } from "@/lib/ingest-bank-meta";
import { prepareMcqSave, writeMcqRows, type McqSaveRow, type SaveCounts } from "@/lib/pdf-mcq-save";

export const runtime = "nodejs";

type BatchFile = {
  fileName?: string;
  chapterId?: string;
  rows?: McqSaveRow[];
};

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    curriculumId?: string;
    gradeId?: string;
    subjectId?: string;
    boardTag?: string;
    files?: BatchFile[];
  }>(request);
  if (parsed.response) return parsed.response;
  const curriculumId = String(parsed.data.curriculumId ?? "");
  const gradeId = String(parsed.data.gradeId ?? "");
  const subjectId = String(parsed.data.subjectId ?? "");
  const files = Array.isArray(parsed.data.files) ? parsed.data.files : [];

  if (!curriculumId || !gradeId || !subjectId) {
    return error("Select Board/Curriculum, Class, and Subject before saving.");
  }
  if (!files.length) return error("Add at least one parsed PDF before saving.");

  const preparedFiles: {
    fileName: string;
    chapterId: string;
    prepared: Awaited<ReturnType<typeof prepareMcqSave>>["prepared"];
  }[] = [];

  for (const [index, file] of files.entries()) {
    const fileName = String(file.fileName ?? `file-${index + 1}`);
    const chapterId = String(file.chapterId ?? "");
    const rows = Array.isArray(file.rows) ? file.rows : [];
    if (!chapterId) return error(`${fileName}: choose a chapter before saving.`);
    if (!rows.length) return error(`${fileName}: add at least one MCQ row before saving.`);
    const node = await resolveCatalogNode({ curriculumId, gradeId, subjectId, chapterId });
    if (!node) return error(`${fileName}: the selected chapter does not belong to that curriculum, class, and subject.`);
    const { prepared, rowErrors } = await prepareMcqSave(subjectId, chapterId, rows);
    if (rowErrors.length) {
      return json({ error: `${fileName}: fix or delete every invalid row before saving.`, fileName, rowErrors }, 400);
    }
    preparedFiles.push({ fileName, chapterId, prepared });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const perFile: ({ fileName: string } & SaveCounts)[] = [];
      const total: SaveCounts = { inserted: 0, updated: 0, skipped: 0 };
      for (const file of preparedFiles) {
        const node = await resolveCatalogNode({
          curriculumId,
          gradeId,
          subjectId,
          chapterId: file.chapterId,
        });
        if (!node) throw new Error(`${file.fileName}: chapter mapping was lost before save.`);
        const meta = ingestBankMetadata({
          curriculumSlug: node.curriculumSlug,
          subjectSlug: node.subjectSlug,
          gradeSlug: node.gradeSlug,
          chapterNumber: node.chapterNumber,
          boardTag: parsed.data.boardTag,
        });
        const counts = await writeMcqRows(tx, {
          curriculumId,
          chapterId: file.chapterId,
          prepared: file.prepared,
          ...meta,
        });
        perFile.push({ fileName: file.fileName, ...counts });
        total.inserted += counts.inserted;
        total.updated += counts.updated;
        total.skipped += counts.skipped;
      }
      return { perFile, total };
    });
    return json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed and the transaction was rolled back.";
    return error(message, 400);
  }
}
