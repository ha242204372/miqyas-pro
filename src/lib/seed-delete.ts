import { eq, inArray } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import {
  mockAnswers,
  mockExamQuestions,
  paperQuestions,
  questionAnswers,
  questions,
} from "../db/schema";
import { isSeedOwnedQuestion } from "./seed-ownership";

type Db = ReturnType<typeof drizzle>;

export type SeedDeleteRow = {
  id: string;
  boardTag?: string | null;
  isCustom?: boolean | null;
  syllabusTags?: string[] | null;
  importBatchId?: string | null;
  ownerScope?: string | null;
  instituteId?: string | null;
  sourceBranchId?: string | null;
};

/** Why a seed cleanup must leave this question alone. Null means the row may be deleted. */
export function seedDeleteBlockReason(row: SeedDeleteRow): string | null {
  if (row.importBatchId) return "import_batch_id";
  if (row.instituteId) return "institute_id";
  if (row.sourceBranchId) return "source_branch_id";
  if (row.ownerScope && row.ownerScope !== "global") return "owner_scope";
  if (row.isCustom) return "custom";
  if (row.boardTag === "PDF-MCQ") return "non-seed source";
  const tags = row.syllabusTags ?? [];
  if (tags.some((tag) => tag.startsWith("adnan-"))) return "adnan tag";
  if (!isSeedOwnedQuestion(row)) return "not seed-owned";
  return null;
}

async function referencedQuestionIds(db: Db, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const [paperRefs, mockRefs, answerRefs] = await Promise.all([
    db
      .select({ questionId: paperQuestions.questionId })
      .from(paperQuestions)
      .where(inArray(paperQuestions.questionId, ids)),
    db
      .select({ questionId: mockExamQuestions.questionId })
      .from(mockExamQuestions)
      .where(inArray(mockExamQuestions.questionId, ids)),
    db
      .select({ questionId: mockAnswers.questionId })
      .from(mockAnswers)
      .where(inArray(mockAnswers.questionId, ids)),
  ]);
  return new Set([
    ...paperRefs.map((row) => row.questionId),
    ...mockRefs.map((row) => row.questionId),
    ...answerRefs.map((row) => row.questionId),
  ]);
}

/**
 * Delete only questions the seed can prove it created and that nothing references.
 * Protected or referenced rows are logged and left in place. A delete error is logged
 * and does not abort the seed.
 */
export async function deleteSeedQuestions(db: Db, ids: string[], context: string) {
  const unique = [...new Set(ids.filter(Boolean))];
  const deleted: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  if (!unique.length) return { deleted, skipped };

  const rows = await db.select().from(questions).where(inArray(questions.id, unique));
  const referenced = await referencedQuestionIds(
    db,
    rows.map((row) => row.id),
  );

  for (const row of rows) {
    const blocked = seedDeleteBlockReason(row);
    if (blocked) {
      skipped.push({ id: row.id, reason: blocked });
      console.log(`Seed kept question ${row.id} (${context}): ${blocked}`);
      continue;
    }
    if (referenced.has(row.id)) {
      skipped.push({ id: row.id, reason: "referenced" });
      console.log(`Seed kept question ${row.id} (${context}): referenced by a paper, mock, or answer`);
      continue;
    }
    try {
      await db.delete(questionAnswers).where(eq(questionAnswers.questionId, row.id));
      await db.delete(questions).where(eq(questions.id, row.id));
      deleted.push(row.id);
    } catch (error) {
      skipped.push({ id: row.id, reason: "delete failed" });
      console.error(`Seed skipped deleting question ${row.id} (${context})`, error);
    }
  }

  return { deleted, skipped };
}
