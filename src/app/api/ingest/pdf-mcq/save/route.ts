import { db } from "@/db";
import { error, json, readJson, withImporter } from "@/lib/http";
import { resolveCatalogNode } from "@/lib/ingest-catalog";
import { ingestBankMetadata } from "@/lib/ingest-bank-meta";
import { recordInsertedBatch } from "@/lib/import-batch";
import { prepareMcqSave, writeMcqRows, type McqSaveRow } from "@/lib/pdf-mcq-save";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    curriculumId?: string;
    gradeId?: string;
    subjectId?: string;
    chapterId?: string;
    boardTag?: string;
    rows?: McqSaveRow[];
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const curriculumId = String(body.curriculumId ?? "");
  const gradeId = String(body.gradeId ?? "");
  const subjectId = String(body.subjectId ?? "");
  const chapterId = String(body.chapterId ?? "");
  const rows = Array.isArray(body.rows) ? body.rows : [];

  if (!curriculumId || !gradeId || !subjectId || !chapterId) {
    return error("Select Board/Curriculum, Class, Subject, and Chapter before saving.");
  }
  if (!rows.length) return error("Add at least one MCQ row before saving.");

  const node = await resolveCatalogNode({ curriculumId, gradeId, subjectId, chapterId });
  if (!node) {
    return error("The selected chapter does not belong to that curriculum, class, and subject.");
  }

  const meta = ingestBankMetadata({
    curriculumSlug: node.curriculumSlug,
    subjectSlug: node.subjectSlug,
    gradeSlug: node.gradeSlug,
    chapterNumber: node.chapterNumber,
    boardTag: body.boardTag,
  });
  const { prepared, rowErrors } = await prepareMcqSave(subjectId, chapterId, rows, {
    prefix: meta.sourcePrefix,
    chapterNumber: meta.chapterNumber,
  });
  if (rowErrors.length) {
    return json({ error: "Fix or delete every invalid row before saving.", rowErrors }, 400);
  }

  try {
    const counts = await db.transaction(async (tx) => {
      const saved = await writeMcqRows(tx, {
        curriculumId,
        chapterId,
        prepared,
        ...meta,
        meta,
      });
      const batch = await recordInsertedBatch(tx, {
        fileName: "import.pdf",
        subjectId,
        chapterId,
        kind: "mcq",
        createdBy: auth.user.id,
        insertedIds: saved.insertedIds,
      });
      return { inserted: saved.inserted, updated: saved.updated, skipped: saved.skipped, batchId: batch?.id ?? null };
    });
    return json(counts);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed and the transaction was rolled back.";
    return error(message, 400);
  }
}
