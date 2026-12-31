import { db } from "@/db";
import { error, json, readJson, withUser } from "@/lib/http";
import { resolveCatalogNode } from "@/lib/ingest-catalog";
import { canImportQuestions, createImportBatch, finishImportBatch } from "@/lib/import-batch";
import { prepareSubjectiveSave, writeSubjectiveRows, type SubjectiveSaveRow } from "@/lib/pdf-subjective-save";
import type { SubjectiveQuestionType } from "@/lib/pdf-subjective";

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
    questionType?: string;
    rows?: SubjectiveSaveRow[];
  }>(request);
  if (parsed.response) return parsed.response;
  const curriculumId = String(parsed.data.curriculumId ?? "");
  const gradeId = String(parsed.data.gradeId ?? "");
  const subjectId = String(parsed.data.subjectId ?? "");
  const chapterId = String(parsed.data.chapterId ?? "");
  const questionType: SubjectiveQuestionType | null =
    parsed.data.questionType === "short" || parsed.data.questionType === "long" ? parsed.data.questionType : null;
  const rows = Array.isArray(parsed.data.rows) ? parsed.data.rows : [];

  if (!curriculumId || !gradeId || !subjectId || !chapterId) {
    return error("Select Board/Curriculum, Class, Subject, and Chapter before saving.");
  }
  if (!questionType) return error("Choose Short Questions or Long Questions before saving.");
  if (!rows.length) return error("Add at least one question row before saving.");

  const node = await resolveCatalogNode({ curriculumId, gradeId, subjectId, chapterId });
  if (!node) {
    return error("The selected chapter does not belong to that curriculum, class, and subject.");
  }

  const { prepared, rowErrors } = await prepareSubjectiveSave(subjectId, chapterId, questionType, rows);
  if (rowErrors.length) {
    return json({ error: "Fix or delete every invalid row before saving.", rowErrors }, 400);
  }

  try {
    const counts = await db.transaction(async (tx) => {
      const batch = await createImportBatch(tx, {
        fileName: "import.pdf",
        subjectId,
        chapterId,
        kind: questionType,
        createdBy: auth.user.id,
      });
      const saved = await writeSubjectiveRows(tx, {
        curriculumId,
        chapterId,
        questionType,
        prepared,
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
