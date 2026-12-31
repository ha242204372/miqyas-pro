import { reevaluateQuestions } from "@/lib/ingest/parse";
import type { BankDuplicateRow, IngestSourceContext } from "@/lib/ingest-source-tag";
import type { IngestQuestion } from "@/lib/ingest/types";

export type ReviewEdit<T extends IngestQuestion = IngestQuestion> = Partial<T>;

export function applyReviewEdit<T extends IngestQuestion>(
  rows: T[],
  match: (row: T) => boolean,
  patch: ReviewEdit<T>,
  existing: BankDuplicateRow[] = [],
  chapterId = "",
  source: IngestSourceContext | null = null,
): T[] {
  return rows.map((row) => {
    if (!match(row)) return row;
    const edited = { ...row, ...patch, extractorReasons: [] };
    const [next] = reevaluateQuestions([edited], existing, chapterId, { contentOnly: true, source });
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

export function markReviewReady<T extends IngestQuestion>(row: T): { row: T; blocked: string | null } {
  if (row.bucket === "already_in_bank" && row.duplicateAction !== "update") {
    return { row, blocked: "This question is already in your bank." };
  }
  if (row.reasons.length) {
    return { row, blocked: row.reasons[0] ?? "This question still needs a fix." };
  }
  return { row: { ...row, bucket: "ready", skipped: false }, blocked: null };
}

export function readySaveRows<T extends IngestQuestion & { skipped?: boolean; saved?: boolean }>(rows: T[]) {
  return rows.filter(
    (row) =>
      !row.skipped &&
      !row.saved &&
      (row.bucket === "ready" || (row.bucket === "already_in_bank" && row.duplicateAction === "update")),
  );
}
