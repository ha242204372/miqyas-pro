import { eq } from "drizzle-orm";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { error, json, readJson } from "@/lib/http";
import { queryQuestions } from "@/lib/questions";
import { questionTypeCode } from "@/lib/catalog-refs";
import { stripQuestionAnswers } from "@/lib/strip-answers";

export async function POST(request: Request) {
  const user = await getSessionUser();
  const viewer = await loadQuestionViewer(user);
  const parsed = await readJson<{
    questionId?: string;
    selectedIds?: string[];
    syllabusTag?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.questionId) return error("questionId is required");
  const current = (await db.select().from(questions).where(eq(questions.id, body.questionId)).limit(1))[0];
  if (!current) return error("Question not found", 404);
  const currentType = await questionTypeCode(current.questionTypeId);

  const selected = new Set(body.selectedIds ?? []);
  let pool = await queryQuestions({
    chapterId: current.chapterId,
    type: currentType,
    syllabusTag: body.syllabusTag || null,
    limit: 400,
    viewer,
  });
  if (!pool.length) {
    pool = await queryQuestions({
      chapterId: current.chapterId,
      type: currentType,
      limit: 400,
      viewer,
    });
  }
  const replacement = pool.find((q) => q.id !== current.id && !selected.has(q.id));
  if (!replacement) return error("No unused question left in this chapter and type", 409);
  return json({ question: user ? replacement : stripQuestionAnswers(replacement) });
}
