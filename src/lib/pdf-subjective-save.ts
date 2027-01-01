import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { questionAnswers, questions } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import type { DuplicateAction, PdfMcqDifficulty } from "@/lib/pdf-mcq";
import {
  cleanedSubjective,
  subjectiveRowIsInvalid,
  validatePdfSubjectiveRow,
  type SubjectiveQuestionType,
} from "@/lib/pdf-subjective";
import type { SaveCounts } from "@/lib/pdf-mcq-save";

export type SubjectiveSaveRow = {
  localId?: string;
  stemEn?: string;
  stemUr?: string;
  answerKeyEn?: string;
  answerKeyUr?: string;
  difficulty?: PdfMcqDifficulty;
  marks?: number;
  smartSyllabus?: string;
  duplicateAction?: DuplicateAction;
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function prepareSubjectiveSave(
  subjectId: string,
  chapterId: string,
  questionType: SubjectiveQuestionType,
  rows: SubjectiveSaveRow[],
) {
  const existing = await findSubjectDuplicates(subjectId, questionType);
  const rowErrors: { index: number; localId: string; errors: Record<string, string> }[] = [];
  const prepared = rows.map((row, index) => {
    const localId = String(row.localId ?? `row-${index + 1}`);
    const stemUr = cleanedSubjective(String(row.stemUr ?? ""));
    const stemEn = cleanedSubjective(String(row.stemEn ?? "")) || stemUr;
    const draft = {
      stemEn,
      stemUr,
      answerKeyEn: cleanedSubjective(String(row.answerKeyEn ?? "")),
      answerKeyUr: cleanedSubjective(String(row.answerKeyUr ?? "")),
      difficulty: row.difficulty ?? "medium",
      marks: Number(row.marks ?? (questionType === "long" ? 5 : 2)),
      smartSyllabus: cleanedSubjective(String(row.smartSyllabus ?? "")),
    };
    const duplicateMatch = matchDuplicate(draft, existing, chapterId);
    const duplicateAction: DuplicateAction = row.duplicateAction === "update" ? "update" : "skip";
    if (duplicateMatch && duplicateAction === "skip") {
      return { localId, draft, duplicateMatch, duplicateAction, skip: true };
    }
    const errors = validatePdfSubjectiveRow(draft);
    if (subjectiveRowIsInvalid(errors)) {
      rowErrors.push({ index, localId, errors: errors as Record<string, string> });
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

export async function writeSubjectiveRows(
  tx: Tx,
  input: {
    curriculumId: string;
    chapterId: string;
    questionType: SubjectiveQuestionType;
    prepared: Awaited<ReturnType<typeof prepareSubjectiveSave>>["prepared"];
    importBatchId?: string;
  },
): Promise<SaveCounts & { insertedIds: string[] }> {
  const typeId = await questionTypeId(input.questionType);
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const insertedIds: string[] = [];
  const boardTag = input.questionType === "long" ? "PDF-LONG" : "PDF-SHORT";

  for (const row of input.prepared) {
    if (row.skip) {
      skipped += 1;
      continue;
    }
    const values = {
      chapterId: input.chapterId,
      curriculumId: input.curriculumId,
      questionTypeId: typeId,
      difficulty: row.draft.difficulty,
      marks: row.draft.marks,
      stemEn: row.draft.stemEn,
      stemUr: row.draft.stemUr || null,
      optionsEn: null,
      optionsUr: null,
      correctOptionIndex: null,
      answerKeyEn: row.draft.answerKeyEn || null,
      answerKeyUr: row.draft.answerKeyUr || null,
      syllabusTags: [row.draft.smartSyllabus],
      smartSyllabusStatus: "included" as const,
      boardTag,
      isCustom: true,
      importBatchId: input.importBatchId ?? null,
    };

    if (row.duplicateAction === "update" && row.duplicateMatch) {
      const current = (
        await tx
          .select({ id: questions.id })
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
          answerKeyEn: values.answerKeyEn,
          answerKeyUr: values.answerKeyUr,
          updatedAt: new Date(),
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
        correctOptionIndex: null,
        correctOptionLetter: null,
        answerKeyEn: values.answerKeyEn,
        answerKeyUr: values.answerKeyUr,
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
        .where(and(eq(questions.chapterId, input.chapterId), eq(questions.stemEn, row.draft.stemEn)))
        .limit(1)
    )[0];
    if (clash) throw new Error("A question with this English stem already exists in the chapter.");

    const created = (await tx.insert(questions).values(values).returning())[0];
    await tx.insert(questionAnswers).values({
      questionId: created.id,
      correctOptionIndex: null,
      correctOptionLetter: null,
      answerKeyEn: values.answerKeyEn,
      answerKeyUr: values.answerKeyUr,
    });
    insertedIds.push(created.id);
    inserted += 1;
  }

  return { inserted, updated, skipped, insertedIds };
}
