import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, questions, subjects } from "@/db/schema";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const track = url.searchParams.get("track") ?? "ptb";
  const rows = await db
    .select({
      id: questions.id,
      stemEn: questions.stemEn,
      stemUr: questions.stemUr,
      stemAr: questions.stemAr,
      optionsEn: questions.optionsEn,
      optionsUr: questions.optionsUr,
      optionsAr: questions.optionsAr,
      correctOptionIndex: questions.correctOptionIndex,
      explanationEn: questions.explanationEn,
      explanationAr: questions.explanationAr,
      chapterName: chapters.nameEn,
      curriculumSlug: curricula.slug,
    })
    .from(questions)
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .where(eq(questions.questionType, "mcq"));

  const filtered = rows.filter((q) => {
    if (track === "job") return q.curriculumSlug === "job-tests";
    if (track === "gcc") return ["qudurat", "tahsili", "cambridge", "ib", "sat"].includes(q.curriculumSlug);
    return ["ptb", "fbise", "kpk", "sindh", "oxford-snc"].includes(q.curriculumSlug);
  });

  const pool = filtered.length ? filtered : rows;
  const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 30);
  return json({ questions: picked, track });
}
