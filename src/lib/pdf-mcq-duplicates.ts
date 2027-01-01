import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, questionTypes, questions } from "@/db/schema";
import { matchDuplicate, type DuplicateMatch, type PdfMcqRow } from "@/lib/pdf-mcq";

export { matchDuplicate };
export type { DuplicateMatch, PdfMcqRow };

export async function findSubjectDuplicates(subjectId: string, questionType?: "mcq" | "short" | "long") {
  const filters = [eq(chapters.subjectId, subjectId)];
  if (questionType) filters.push(eq(questionTypes.code, questionType));
  return db
    .select({
      id: questions.id,
      chapterId: questions.chapterId,
      stemEn: questions.stemEn,
      stemUr: questions.stemUr,
      syllabusTags: questions.syllabusTags,
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .where(and(...filters));
}
