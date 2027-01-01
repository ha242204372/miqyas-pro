import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, questions } from "@/db/schema";
import { normalizeStem, type DuplicateMatch, type PdfMcqRow } from "@/lib/pdf-mcq";

export async function findSubjectDuplicates(subjectId: string) {
  return db
    .select({
      id: questions.id,
      chapterId: questions.chapterId,
      stemEn: questions.stemEn,
      stemUr: questions.stemUr,
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .where(eq(chapters.subjectId, subjectId));
}

export function matchDuplicate(
  row: Pick<PdfMcqRow, "stemEn" | "stemUr">,
  existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[],
  chapterId: string,
): DuplicateMatch | null {
  const stemEn = normalizeStem(row.stemEn);
  const stemUr = normalizeStem(row.stemUr);
  if (!stemEn && !stemUr) return null;
  const ranked = [...existing].sort((a, b) => Number(b.chapterId === chapterId) - Number(a.chapterId === chapterId));
  for (const item of ranked) {
    const sameEn = stemEn && normalizeStem(item.stemEn) === stemEn;
    const sameUr = stemUr && item.stemUr && normalizeStem(item.stemUr) === stemUr;
    if (sameEn || sameUr) {
      return { id: item.id, stemEn: item.stemEn, chapterId: item.chapterId };
    }
  }
  return null;
}
