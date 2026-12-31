import { db } from "@/db";
import { error, json, readJson, withUser } from "@/lib/http";
import { resolveCatalogNode } from "@/lib/ingest-catalog";
import type { SaveCounts } from "@/lib/pdf-mcq-save";
import { canImportQuestions, createImportBatch, finishImportBatch } from "@/lib/import-batch";
import { prepareSubjectiveSave, writeSubjectiveRows, type SubjectiveSaveRow } from "@/lib/pdf-subjective-save";
import type { SubjectiveQuestionType } from "@/lib/pdf-subjective";

export const runtime = "nodejs";

type BatchFile = {
  fileName?: string;
  chapterId?: string;
  rows?: SubjectiveSaveRow[];
};

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canImportQuestions(auth.user.role)) return error("Only staff can import questions.", 403);
  const parsed = await readJson<{
    curriculumId?: string;
    gradeId?: string;
    subjectId?: string;
    questionType?: string;
    files?: BatchFile[];
  }>(request);
  if (parsed.response) return parsed.response;
  const curriculumId = String(parsed.data.curriculumId ?? "");
  const gradeId = String(parsed.data.gradeId ?? "");
  const subjectId = String(parsed.data.subjectId ?? "");
  const questionType: SubjectiveQuestionType | null =
    parsed.data.questionType === "short" || parsed.data.questionType === "long" ? parsed.data.questionType : null;
  const files = Array.isArray(parsed.data.files) ? parsed.data.files : [];

  if (!curriculumId || !gradeId || !subjectId) {
    return error("Select Board/Curriculum, Class, and Subject before saving.");
  }
  if (!questionType) return error("Choose Short Questions or Long Questions before saving.");
  if (!files.length) return error("Add at least one parsed PDF before saving.");

  const preparedFiles: {
    fileName: string;
    chapterId: string;
    prepared: Awaited<ReturnType<typeof prepareSubjectiveSave>>["prepared"];
  }[] = [];

  for (const [index, file] of files.entries()) {
    const fileName = String(file.fileName ?? `file-${index + 1}`);
    const chapterId = String(file.chapterId ?? "");
    const rows = Array.isArray(file.rows) ? file.rows : [];
    if (!chapterId) return error(`${fileName}: choose a chapter before saving.`);
    if (!rows.length) return error(`${fileName}: add at least one question row before saving.`);
    const node = await resolveCatalogNode({ curriculumId, gradeId, subjectId, chapterId });
    if (!node) return error(`${fileName}: the selected chapter does not belong to that curriculum, class, and subject.`);
    const { prepared, rowErrors } = await prepareSubjectiveSave(subjectId, chapterId, questionType, rows);
    if (rowErrors.length) {
      return json({ error: `${fileName}: fix or delete every invalid row before saving.`, fileName, rowErrors }, 400);
    }
    preparedFiles.push({ fileName, chapterId, prepared });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const perFile: ({ fileName: string; batchId: string } & SaveCounts)[] = [];
      const total: SaveCounts = { inserted: 0, updated: 0, skipped: 0 };
      for (const file of preparedFiles) {
        const batch = await createImportBatch(tx, {
          fileName: file.fileName,
          subjectId,
          chapterId: file.chapterId,
          kind: questionType,
          createdBy: auth.user.id,
        });
        const counts = await writeSubjectiveRows(tx, {
          curriculumId,
          chapterId: file.chapterId,
          questionType,
          prepared: file.prepared,
          importBatchId: batch.id,
        });
        await finishImportBatch(tx, batch.id, counts.inserted);
        perFile.push({ fileName: file.fileName, batchId: batch.id, ...counts });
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
