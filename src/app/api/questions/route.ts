import { db } from "@/db";
import { chapters, questions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { error, json, readJson, withUser } from "@/lib/http";
import { countQuestions, queryQuestions } from "@/lib/questions";
import { upsertQuestionAnswer } from "@/lib/question-answers";
import { questionTypeId } from "@/lib/catalog-refs";
import { getSessionUser } from "@/lib/auth";
import { chapterAllowedForInstitute } from "@/lib/chapter-access";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { stripQuestionAnswers } from "@/lib/strip-answers";

export async function GET(request: Request) {
  const user = await getSessionUser();
  const viewer = await loadQuestionViewer(user);
  const url = new URL(request.url);
  const chapterIds = url.searchParams.get("chapterIds")?.split(",").filter(Boolean);
  const filters = {
    region: url.searchParams.get("region"),
    curriculumId: url.searchParams.get("curriculumId"),
    subjectId: url.searchParams.get("subjectId"),
    chapterId: url.searchParams.get("chapterId"),
    chapterIds,
    type: url.searchParams.get("type"),
    difficulty: url.searchParams.get("difficulty"),
    search: url.searchParams.get("search"),
    syllabusTag: url.searchParams.get("syllabusTag"),
  };
  const limit = Math.min(2000, Math.max(1, Number(url.searchParams.get("limit") ?? 200) || 200));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  const [items, counts] = await Promise.all([
    queryQuestions({ ...filters, limit, offset, viewer }),
    countQuestions({ ...filters, viewer }),
  ]);
  return json({
    questions: user ? items : items.map((question) => stripQuestionAnswers(question)),
    total: counts.total,
    limit,
    offset,
    counts: { mcq: counts.mcq, short: counts.short, long: counts.long },
  });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.chapterId || !body.stemEn) return error("chapterId and stemEn are required");
  const chapter = await db
    .select({
      chapterId: chapters.id,
      curriculumId: questions.curriculumId,
    })
    .from(chapters)
    .leftJoin(questions, eq(questions.chapterId, chapters.id))
    .where(eq(chapters.id, body.chapterId))
    .limit(1);

  const { curricula, grades, subjects } = await import("@/db/schema");
  const node = await db
    .select({ curriculumId: curricula.id })
    .from(chapters)
    .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
    .innerJoin(grades, eq(subjects.gradeId, grades.id))
    .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
    .where(eq(chapters.id, body.chapterId))
    .limit(1);
  if (!node[0]) return error("Chapter not found", 404);
  if (!(await chapterAllowedForInstitute(body.chapterId, auth.user.instituteId))) {
    return error("Chapter not found", 404);
  }
  void chapter;

  const inserted = await db
    .insert(questions)
    .values({
      chapterId: body.chapterId,
      curriculumId: node[0].curriculumId,
      questionTypeId: await questionTypeId(body.questionType ?? "mcq"),
      difficulty: body.difficulty ?? "medium",
      marks: Number(body.marks ?? 1),
      stemEn: body.stemEn,
      stemUr: body.stemUr || null,
      stemAr: body.stemAr || null,
      optionsEn: body.optionsEn ?? null,
      optionsUr: body.optionsUr ?? null,
      optionsAr: body.optionsAr ?? null,
      correctOptionIndex:
        body.correctOptionIndex === undefined || body.correctOptionIndex === null
          ? null
          : Number(body.correctOptionIndex),
      answerKeyEn: body.answerKeyEn || null,
      answerKeyUr: body.answerKeyUr || null,
      answerKeyAr: body.answerKeyAr || null,
      explanationEn: body.explanationEn || null,
      explanationAr: body.explanationAr || null,
      boardTag: body.boardTag || "CUSTOM",
      isCustom: true,
      ownerScope: "private",
      instituteId: auth.user.instituteId,
    })
    .returning();
  await upsertQuestionAnswer(inserted[0].id, {
    correctOptionIndex: inserted[0].correctOptionIndex,
    answerKeyEn: inserted[0].answerKeyEn,
    answerKeyUr: inserted[0].answerKeyUr,
    answerKeyAr: inserted[0].answerKeyAr,
    explanationEn: inserted[0].explanationEn,
    explanationAr: inserted[0].explanationAr,
  });
  return json({ question: inserted[0] }, 201);
}
