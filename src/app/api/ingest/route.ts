import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiQuestionDrafts, knowledgeSources, questions, questionTypes } from "@/db/schema";
import { questionTypeId } from "@/lib/catalog-refs";
import { draftIdentity } from "@/lib/draft-identity";
import { collapseDuplicatePendingDrafts } from "@/lib/ingest-queue";
import { extractQuestions, extractorBadge, extractorMode, similarity } from "@/lib/ai-extractor";
import { error, json, readJson, withImporter } from "@/lib/http";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  await collapseDuplicatePendingDrafts(auth.user.instituteId);
  const sources = await db
    .select()
    .from(knowledgeSources)
    .where(eq(knowledgeSources.instituteId, auth.user.instituteId))
    .orderBy(desc(knowledgeSources.createdAt));
  const drafts = await db
    .select({ draft: aiQuestionDrafts, questionType: questionTypes.code })
    .from(aiQuestionDrafts)
    .innerJoin(questionTypes, eq(aiQuestionDrafts.questionTypeId, questionTypes.id))
    .innerJoin(knowledgeSources, eq(aiQuestionDrafts.sourceId, knowledgeSources.id))
    .where(eq(knowledgeSources.instituteId, auth.user.instituteId))
    .orderBy(desc(aiQuestionDrafts.createdAt));
  const seenPending = new Set<string>();
  const uniqueDrafts = [];
  for (const row of [...drafts].reverse()) {
    const draft = { ...row.draft, questionType: row.questionType };
    if (draft.status === "pending_review") {
      const key = draftIdentity(draft.stemEn);
      if (seenPending.has(key)) continue;
      seenPending.add(key);
    }
    uniqueDrafts.push(draft);
  }
  uniqueDrafts.reverse();
  return json({
    mode: extractorMode(),
    badge: extractorBadge(extractorMode()),
    sources,
    drafts: uniqueDrafts,
  });
}

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    title?: string;
    curriculumId?: string;
    subjectId?: string;
    chapterId?: string;
    syllabusTag?: string;
    sourceType?: "book_image" | "past_paper_image" | "syllabus_text" | "raw_text";
    fileName?: string;
    mimeType?: string;
    imageDataUrl?: string;
    text?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.curriculumId) return error("curriculumId is required");
  if (!body.text && !body.imageDataUrl) return error("Provide an image or pasted text");

  const extracted = await extractQuestions({
    text: body.text,
    imageDataUrl: body.imageDataUrl,
  });

  const source = (
    await db
      .insert(knowledgeSources)
      .values({
        instituteId: auth.user.instituteId,
        curriculumId: body.curriculumId,
        subjectId: body.subjectId || null,
        title: body.title || body.fileName || "Untitled source",
        sourceType: body.sourceType ?? (body.imageDataUrl ? "book_image" : "raw_text"),
        fileName: body.fileName || null,
        mimeType: body.mimeType || null,
        imageDataUrl: body.imageDataUrl || null,
        extractedText: body.text || extracted.drafts.map((d) => d.stemEn).join("\n\n") || null,
        status: extracted.drafts.length ? "processed" : "pending",
      })
      .returning()
  )[0];

  await collapseDuplicatePendingDrafts(auth.user.instituteId);
  const existing = await db.select({ id: questions.id, stemEn: questions.stemEn }).from(questions);
  const pending = await db
    .select({ draft: aiQuestionDrafts, questionType: questionTypes.code })
    .from(aiQuestionDrafts)
    .innerJoin(questionTypes, eq(aiQuestionDrafts.questionTypeId, questionTypes.id))
    .innerJoin(knowledgeSources, eq(aiQuestionDrafts.sourceId, knowledgeSources.id))
    .where(and(eq(knowledgeSources.instituteId, auth.user.instituteId), eq(aiQuestionDrafts.status, "pending_review")));
  const created = [];
  const seen = new Set<string>();
  for (const draft of extracted.drafts) {
    const stemKey = draftIdentity(draft.stemEn);
    if (!stemKey || seen.has(stemKey)) continue;
    seen.add(stemKey);
    const already = pending.find((row) => draftIdentity(row.draft.stemEn) === stemKey);
    if (already) {
      created.push({ ...already.draft, questionType: already.questionType });
      continue;
    }
    let best = { score: 0, id: null as string | null };
    for (const q of existing) {
      const score = similarity(draft.stemEn, q.stemEn);
      if (score > best.score) best = { score, id: q.id };
    }
    const inserted = await db
      .insert(aiQuestionDrafts)
      .values({
        sourceId: source.id,
        chapterId: body.chapterId || null,
        questionTypeId: await questionTypeId(draft.questionType),
        difficulty: draft.difficulty,
        marks: draft.marks,
        stemEn: draft.stemEn,
        stemUr: draft.stemUr ?? null,
        stemAr: draft.stemAr ?? null,
        optionsEn: draft.optionsEn ?? null,
        optionsUr: draft.optionsUr ?? null,
        optionsAr: draft.optionsAr ?? null,
        correctOptionIndex: draft.correctOptionIndex ?? null,
        answerKeyEn: draft.answerKeyEn ?? null,
        answerKeyUr: draft.answerKeyUr ?? null,
        answerKeyAr: draft.answerKeyAr ?? null,
        explanationEn: draft.explanationEn ?? null,
        explanationAr: draft.explanationAr ?? null,
        latexValid: draft.latexValid,
        duplicateScore: Number(best.score.toFixed(3)),
        duplicateOfQuestionId: best.score >= 0.72 ? best.id : null,
        syllabusTags: body.syllabusTag ? [body.syllabusTag] : [],
        status: "pending_review",
      })
      .returning();
    if (inserted[0]) created.push(inserted[0]);
  }

  return json({
    source,
    drafts: created,
    mode: extracted.mode,
    badge: extractorBadge(extracted.mode),
    note: extracted.note ?? null,
  });
}
