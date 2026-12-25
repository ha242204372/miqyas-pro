import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, questionAnswers, questions, subjects } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { error, json, readJson, withUser } from "@/lib/http";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import {
  OPTION_LETTERS,
  rowIsInvalid,
  stripInvisible,
  validatePdfMcqRow,
  type DuplicateAction,
  type PdfMcqDifficulty,
} from "@/lib/pdf-mcq";

export const runtime = "nodejs";

type SaveRow = {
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
};

function cleaned(value: string) {
  return stripInvisible(value).replace(/\s+/g, " ").trim();
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    curriculumId?: string;
    gradeId?: string;
    subjectId?: string;
    chapterId?: string;
    rows?: SaveRow[];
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

  const node = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        gradeId: grades.id,
        curriculumId: curricula.id,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
      .where(eq(chapters.id, chapterId))
      .limit(1)
  )[0];
  if (!node || node.subjectId !== subjectId || node.gradeId !== gradeId || node.curriculumId !== curriculumId) {
    return error("The selected chapter does not belong to that curriculum, class, and subject.");
  }

  const existing = await findSubjectDuplicates(subjectId);
  const rowErrors: { index: number; localId: string; errors: Record<string, string> }[] = [];
  const prepared = rows.map((row, index) => {
    const localId = String(row.localId ?? `row-${index + 1}`);
    const optionsEn = [0, 1, 2, 3].map((index) => cleaned(String(row.optionsEn?.[index] ?? "")));
    const optionsUr = [0, 1, 2, 3].map((index) => cleaned(String(row.optionsUr?.[index] ?? "")));
    const stemUr = cleaned(String(row.stemUr ?? ""));
    const stemEn = cleaned(String(row.stemEn ?? "")) || stemUr;
    const draft = {
      stemEn,
      stemUr,
      optionsEn,
      optionsUr,
      correctOptionIndex: row.correctOptionIndex ?? null,
      difficulty: row.difficulty ?? "medium",
      marks: Number(row.marks ?? 1),
      smartSyllabus: cleaned(String(row.smartSyllabus ?? "")),
    };
    const duplicateMatch = matchDuplicate(draft, existing, chapterId);
    const duplicateAction: DuplicateAction = row.duplicateAction === "update" ? "update" : "skip";
    if (duplicateMatch && duplicateAction === "skip") {
      return { localId, draft, duplicateMatch, duplicateAction, skip: true };
    }
    const errors = validatePdfMcqRow(draft);
    if (rowIsInvalid(errors)) {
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

  if (rowErrors.length) {
    return json({ error: "Fix or delete every invalid row before saving.", rowErrors }, 400);
  }

  const typeId = await questionTypeId("mcq");
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  try {
    await db.transaction(async (tx) => {
      for (const row of prepared) {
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
          chapterId,
          curriculumId,
          questionTypeId: typeId,
          difficulty: row.draft.difficulty,
          marks: row.draft.marks,
          stemEn: row.draft.stemEn,
          stemUr: row.draft.stemUr || null,
          optionsEn: row.draft.optionsEn.some((item) => item) ? row.draft.optionsEn : row.draft.optionsUr,
          optionsUr: urduOptions,
          correctOptionIndex: index,
          answerKeyEn,
          answerKeyUr,
          syllabusTags: [row.draft.smartSyllabus],
          smartSyllabusStatus: "included" as const,
          boardTag: "PDF-MCQ",
          isCustom: true,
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
            .where(and(eq(questions.chapterId, chapterId), eq(questions.stemEn, row.draft.stemEn)))
            .limit(1)
        )[0];
        if (clash) throw new Error("A question with this English stem already exists in the chapter.");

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
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed and the transaction was rolled back.";
    return error(message, 400);
  }

  return json({ inserted, updated, skipped });
}
