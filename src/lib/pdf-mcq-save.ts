import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questionAnswers, questions } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { contentGateReasons, normalizeContentRow } from "@/lib/ingest/content-validate";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import {
  OPTION_LETTERS,
  stripInvisible,
  type DuplicateAction,
  type PdfMcqDifficulty,
} from "@/lib/pdf-mcq";

export type McqSaveRow = {
  localId?: string;
  stemEn?: string;
  stemUr?: string;
  optionsEn?: string[];
  optionsUr?: string[];
  correctOptionIndex?: number | null;
  difficulty?: PdfMcqDifficulty;
  marks?: number;
  smartSyllabus?: string;
  duplicateAction?: DuplicateAction;
  needsReview?: boolean;
  reviewReasons?: string[];
};

export type SaveCounts = { inserted: number; updated: number; skipped: number };

function cleaned(value: string) {
  return stripInvisible(value).replace(/\s+/g, " ").trim();
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function prepareMcqSave(subjectId: string, chapterId: string, rows: McqSaveRow[]) {
  const existing = await findSubjectDuplicates(subjectId);
  const rowErrors: { index: number; localId: string; errors: Record<string, string> }[] = [];
  const prepared = rows.map((row, index) => {
    const localId = String(row.localId ?? `row-${index + 1}`);
    const normalized = normalizeContentRow({
      stemEn: row.stemEn,
      stemUr: row.stemUr,
      optionsEn: row.optionsEn,
      optionsUr: row.optionsUr,
      correctOptionIndex: row.correctOptionIndex ?? null,
    });
    const draft = {
      stemEn: normalized.stemEn,
      stemUr: normalized.stemUr,
      optionsEn: normalized.optionsEn,
      optionsUr: normalized.optionsUr,
      correctOptionIndex: normalized.correctOptionIndex,
      difficulty: row.difficulty ?? "medium",
      marks: Number(row.marks ?? 1),
      smartSyllabus: cleaned(String(row.smartSyllabus ?? "")),
    };
    const duplicateMatch = matchDuplicate(
      { stemEn: draft.stemEn || draft.stemUr, stemUr: draft.stemUr },
      existing,
      chapterId,
    );
    const duplicateAction: DuplicateAction = row.duplicateAction === "update" ? "update" : "skip";
    if (duplicateMatch && duplicateAction === "skip") {
      return { localId, draft, duplicateMatch, duplicateAction, skip: true };
    }
    const reasons = contentGateReasons(draft);
    if (reasons.length) {
      rowErrors.push({ index, localId, errors: { row: reasons[0] ?? "This question still needs a fix." } });
    }
    if (!draft.smartSyllabus) {
      rowErrors.push({ index, localId, errors: { smartSyllabus: "Smart Syllabus tag is required." } });
    }
    if (row.difficulty && row.difficulty !== "easy" && row.difficulty !== "medium" && row.difficulty !== "hard") {
      rowErrors.push({ index, localId, errors: { difficulty: "Difficulty must be easy, medium, or hard." } });
    }
    if (duplicateAction === "update" && !duplicateMatch) {
      rowErrors.push({
        index,
        localId,
        errors: { row: "Update was selected, but this row is not a PostgreSQL duplicate." },
      });
    }
    return { localId, draft, duplicateMatch, duplicateAction, skip: false };
  });
  return { prepared, rowErrors };
}

export async function writeMcqRows(
  tx: Tx,
  input: {
    curriculumId: string;
    chapterId: string;
    prepared: Awaited<ReturnType<typeof prepareMcqSave>>["prepared"];
    boardTag?: string;
    isCustom?: boolean;
    syllabusTags?: string[];
  },
): Promise<SaveCounts> {
  const typeId = await questionTypeId("mcq");
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of input.prepared) {
    if (row.skip) {
      skipped += 1;
      continue;
    }
    const index = row.draft.correctOptionIndex as 0 | 1 | 2 | 3;
    const answerKeyEn = row.draft.optionsEn[index] || row.draft.optionsUr[index] || "";
    const answerKeyUr = row.draft.optionsUr[index] || null;
    if (row.draft.optionsEn[index] && answerKeyEn !== row.draft.optionsEn[index]) {
      throw new Error("Answer key does not match the selected English option.");
    }
    if (row.draft.optionsUr[index] && answerKeyUr !== row.draft.optionsUr[index]) {
      throw new Error("Answer key does not match the selected Urdu option.");
    }
    const urduOptions = row.draft.optionsUr.some((item) => item) ? row.draft.optionsUr : null;
    const values = {
      chapterId: input.chapterId,
      curriculumId: input.curriculumId,
      questionTypeId: typeId,
      difficulty: row.draft.difficulty,
      marks: row.draft.marks,
      stemEn: row.draft.stemEn || row.draft.stemUr,
      stemUr: row.draft.stemUr || null,
      optionsEn: row.draft.optionsEn.some((item) => item) ? row.draft.optionsEn : row.draft.optionsUr,
      optionsUr: urduOptions,
      correctOptionIndex: index,
      answerKeyEn,
      answerKeyUr,
      syllabusTags: input.syllabusTags ?? [row.draft.smartSyllabus],
      smartSyllabusStatus: "included" as const,
      boardTag: input.boardTag ?? "PDF-MCQ",
      isCustom: input.isCustom ?? true,
    };

    if (row.duplicateAction === "update" && row.duplicateMatch) {
      const current = (
        await tx
          .select({ id: questions.id, chapterId: questions.chapterId })
          .from(questions)
          .where(eq(questions.id, row.duplicateMatch.id))
          .limit(1)
      )[0];
      if (!current) throw new Error("The duplicate question is no longer in the bank.");
      await tx
        .update(questions)
        .set({
          difficulty: values.difficulty,
          marks: values.marks,
          stemEn: values.stemEn,
          stemUr: values.stemUr,
          optionsEn: values.optionsEn,
          optionsUr: values.optionsUr,
          correctOptionIndex: values.correctOptionIndex,
          answerKeyEn: values.answerKeyEn,
          answerKeyUr: values.answerKeyUr,
        })
        .where(eq(questions.id, current.id));
      const answer = (
        await tx
          .select({ id: questionAnswers.id })
          .from(questionAnswers)
          .where(eq(questionAnswers.questionId, current.id))
          .limit(1)
      )[0];
      const answerValues = {
        questionId: current.id,
        correctOptionIndex: index,
        correctOptionLetter: OPTION_LETTERS[index],
        answerKeyEn,
        answerKeyUr,
        updatedAt: new Date(),
      };
      if (answer) {
        await tx.update(questionAnswers).set(answerValues).where(eq(questionAnswers.id, answer.id));
      } else {
        await tx.insert(questionAnswers).values(answerValues);
      }
      updated += 1;
      continue;
    }

    const clash = (
      await tx
        .select({ id: questions.id })
        .from(questions)
        .where(and(eq(questions.chapterId, input.chapterId), eq(questions.stemEn, row.draft.stemEn || row.draft.stemUr)))
        .limit(1)
    )[0];
    if (clash) {
      skipped += 1;
      continue;
    }

    const created = (await tx.insert(questions).values(values).returning())[0];
    await tx.insert(questionAnswers).values({
      questionId: created.id,
      correctOptionIndex: index,
      correctOptionLetter: OPTION_LETTERS[index],
      answerKeyEn,
      answerKeyUr,
    });
    inserted += 1;
  }

  return { inserted, updated, skipped };
}
