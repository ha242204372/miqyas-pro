import { reevaluateQuestions } from "@/lib/ingest/parse";
import type { IngestQuestion } from "@/lib/ingest/types";

export type ReviewEdit<T extends IngestQuestion = IngestQuestion> = Partial<T>;

export function applyReviewEdit<T extends IngestQuestion>(
  rows: T[],
  match: (row: T) => boolean,
  patch: ReviewEdit<T>,
  existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[] = [],
  chapterId = "",
): T[] {
  return rows.map((row) => {
    if (!match(row)) return row;
    const edited = { ...row, ...patch };
    const [next] = reevaluateQuestions([edited], existing, chapterId);
    return {
      ...row,
      ...next,
      localId: row.localId,
      page: row.page,
      bbox: row.bbox,
      cropUrl: row.cropUrl,
      difficulty: edited.difficulty,
      marks: edited.marks,
      duplicateAction: edited.duplicateAction === "update" ? "update" : "skip",
    } as T;
  });
}
