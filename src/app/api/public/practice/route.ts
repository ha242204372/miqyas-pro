import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, questionAnswers, questions, questionTypes, subjects } from "@/db/schema";
import { resolveAnswer } from "@/lib/question-answers";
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
      answerId: questionAnswers.id,
      answerKeyIndex: questionAnswers.correctOptionIndex,
      answerExplanationEn: questionAnswers.explanationEn,
      answerExplanationAr: questionAnswers.explanationAr,
      chapterName: chapters.nameEn,
      curriculumSlug: curricula.slug,
    })
    .from(questions)
    .leftJoin(questionAnswers, eq(questionAnswers.questionId, questions.id))
    .innerJoin(chapters, eq(questions.chapterId, chapters.id))
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .innerJoin(questionTypes, eq(questions.questionTypeId, questionTypes.id))
    .where(and(eq(questionTypes.code, "mcq"), eq(questions.ownerScope, "global")));

  const filtered = rows.filter((q) => {
    if (track === "job") return q.curriculumSlug === "job-tests";
    if (track === "gcc") return ["qudurat", "tahsili", "cambridge", "ib", "sat"].includes(q.curriculumSlug);
    return ["ptb", "fbise", "kpk", "sindh", "oxford-snc"].includes(q.curriculumSlug);
  });

  const pool = filtered.length ? filtered : rows;
  const picked = [...pool].sort(() => Math.random() - 0.5).slice(0, 30).map((q) => {
    const key = resolveAnswer(
      {
        correctOptionIndex: q.correctOptionIndex,
        answerKeyEn: null,
        answerKeyUr: null,
        answerKeyAr: null,
        explanationEn: q.explanationEn,
        explanationAr: q.explanationAr,
      },
      !q.answerId
        ? null
        : {
            correctOptionIndex: q.answerKeyIndex,
            answerKeyEn: null,
            answerKeyUr: null,
            answerKeyAr: null,
            explanationEn: q.answerExplanationEn,
            explanationUr: null,
            explanationAr: q.answerExplanationAr,
          },
    );
    return {
      id: q.id,
      stemEn: q.stemEn,
      stemUr: q.stemUr,
      stemAr: q.stemAr,
      optionsEn: q.optionsEn,
      optionsUr: q.optionsUr,
      optionsAr: q.optionsAr,
      correctOptionIndex: key.correctOptionIndex,
      explanationEn: key.explanationEn,
      explanationAr: key.explanationAr,
      chapterName: q.chapterName,
      curriculumSlug: q.curriculumSlug,
    };
  });
  return json({ questions: picked, track });
}
