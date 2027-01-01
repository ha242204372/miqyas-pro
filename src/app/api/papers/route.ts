import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { paperQuestions, papers, questions } from "@/db/schema";
import { error, json, readJson, withUser } from "@/lib/http";
import { listPapers } from "@/lib/papers";

async function uniqueTitle(instituteId: string, title: string) {
  const base = title.trim() || "Untitled paper";
  let candidate = base;
  for (let n = 2; n < 1000; n += 1) {
    const existing = await db
      .select({ id: papers.id })
      .from(papers)
      .where(and(eq(papers.instituteId, instituteId), eq(papers.title, candidate)))
      .limit(1);
    if (!existing[0]) return candidate;
    candidate = `${base} (${n})`;
  }
  return `${base} ${Date.now()}`;
}

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const items = await listPapers(auth.user.instituteId);
  return json({ papers: items });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.title || !body.curriculumId || !body.subjectId) {
    return error("title, curriculumId and subjectId are required");
  }
  const questionIds: string[] = Array.isArray(body.questionIds) ? body.questionIds : [];
  if (!questionIds.length) return error("Select at least one question");

  const qRows = await db.select().from(questions).where(inArray(questions.id, questionIds));
  const marksById = (body.marksById ?? {}) as Record<string, number>;
  const totalMarks = questionIds.reduce((sum, id) => {
    const q = qRows.find((row) => row.id === id);
    const override = Number(marksById[id]);
    return sum + (Number.isFinite(override) ? override : (q?.marks ?? 0));
  }, 0);

  let inserted;
  const title = await uniqueTitle(auth.user.instituteId, String(body.title));
  try {
    inserted = await db
    .insert(papers)
    .values({
      instituteId: auth.user.instituteId,
      createdBy: auth.user.id,
      title,
      curriculumId: body.curriculumId,
      subjectId: body.subjectId,
      medium: body.medium ?? "en",
      layoutMode: body.layoutMode ?? "1-P",
      watermarkText: body.watermarkText ?? null,
      showAnswerKey: Boolean(body.showAnswerKey),
      showOmrSheet: Boolean(body.showOmrSheet),
      totalMarks,
      status: body.status ?? "draft",
      headerJson: body.headerJson ?? null,
      setCount: Number(body.setCount ?? 1),
      orPairing: Boolean(body.orPairing),
      answerSpace: body.answerSpace ?? "normal",
      twoUp: Boolean(body.twoUp),
      showRubric: Boolean(body.showRubric),
      showQr: body.showQr !== false,
      studioJson: body.studioJson ?? null,
    })
    .returning();
  } catch (err) {
    const parts: string[] = [];
    let current: unknown = err;
    for (let i = 0; i < 4 && current; i += 1) {
      if (current instanceof Error) parts.push(current.message);
      if (typeof current === "object" && current && "code" in current) parts.push(String((current as { code?: string }).code));
      if (typeof current === "object" && current && "constraint" in current) parts.push(String((current as { constraint?: string }).constraint));
      current = typeof current === "object" && current && "cause" in current ? (current as { cause?: unknown }).cause : null;
    }
    const message = parts.join(" ");
    if (message.includes("23505") || message.includes("papers_institute_title_uidx") || message.includes("duplicate key")) {
      const retryTitle = `${title} ${Date.now()}`;
      inserted = await db
        .insert(papers)
        .values({
          instituteId: auth.user.instituteId,
          createdBy: auth.user.id,
          title: retryTitle,
          curriculumId: body.curriculumId,
          subjectId: body.subjectId,
          medium: body.medium ?? "en",
          layoutMode: body.layoutMode ?? "1-P",
          watermarkText: body.watermarkText ?? null,
          showAnswerKey: Boolean(body.showAnswerKey),
          showOmrSheet: Boolean(body.showOmrSheet),
          totalMarks,
          status: body.status ?? "draft",
          headerJson: body.headerJson ?? null,
          setCount: Number(body.setCount ?? 1),
          orPairing: Boolean(body.orPairing),
          answerSpace: body.answerSpace ?? "normal",
          twoUp: Boolean(body.twoUp),
          showRubric: Boolean(body.showRubric),
          showQr: body.showQr !== false,
          studioJson: body.studioJson ?? null,
        })
        .returning();
    } else {
      throw err;
    }
  }

  await db.insert(paperQuestions).values(
    questionIds.map((questionId, index) => ({
      paperId: inserted[0].id,
      questionId,
      sortOrder: index,
      marksOverride: Number.isFinite(Number(marksById[questionId]))
        ? Number(marksById[questionId])
        : (qRows.find((q) => q.id === questionId)?.marks ?? 1),
    })),
  );

  return json({ paper: inserted[0] }, 201);
}
