import { db } from "@/db";
import { error, json, readJson, withUser } from "@/lib/http";
import { resolveCatalogNode } from "@/lib/ingest-catalog";
import { ingestBankMetadata } from "@/lib/ingest-bank-meta";
import { canImportQuestions, createImportBatch, finishImportBatch } from "@/lib/import-batch";
import { prepareMcqSave, writeMcqRows, type McqSaveRow } from "@/lib/pdf-mcq-save";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canImportQuestions(auth.user.role)) return error("Only staff can import questions.", 403);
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
      const batch = await createImportBatch(tx, {
        fileName: "import.pdf",
        subjectId,
        chapterId,
        kind: "mcq",
        createdBy: auth.user.id,
      });
      const saved = await writeMcqRows(tx, {
        curriculumId,
        chapterId,
        prepared,
        ...meta,
        meta,
        importBatchId: batch.id,
      });
      await finishImportBatch(tx, batch.id, saved.inserted);
      return { ...saved, batchId: batch.id };
    });
    return json(counts);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed and the transaction was rolled back.";
    return error(message, 400);
  }
}
