import { eq } from "drizzle-orm";
import { db } from "@/db";
import { aiQuestionDrafts } from "@/db/schema";
import { validateLatex } from "@/lib/ai-extractor";
import { questionTypeId } from "@/lib/catalog-refs";
import { error, json, readJson, withImporter, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const existing = (await db.select().from(aiQuestionDrafts).where(eq(aiQuestionDrafts.id, id)).limit(1))[0];
  if (!existing) return error("Draft not found", 404);
  const stemEn = body.stemEn ?? existing.stemEn;
  const updated = await db
    .update(aiQuestionDrafts)
    .set({
      questionTypeId: body.questionType
        ? await questionTypeId(body.questionType)
        : existing.questionTypeId,
      difficulty: body.difficulty ?? existing.difficulty,
      marks: body.marks ?? existing.marks,
      stemEn,
      stemUr: body.stemUr ?? existing.stemUr,
      stemAr: body.stemAr ?? existing.stemAr,
      optionsEn: body.optionsEn ?? existing.optionsEn,
      optionsUr: body.optionsUr ?? existing.optionsUr,
      optionsAr: body.optionsAr ?? existing.optionsAr,
      correctOptionIndex: body.correctOptionIndex ?? existing.correctOptionIndex,
      answerKeyEn: body.answerKeyEn ?? existing.answerKeyEn,
      syllabusTags: body.syllabusTags ?? existing.syllabusTags,
      latexValid: validateLatex(stemEn),
    })
    .where(eq(aiQuestionDrafts.id, id))
    .returning();
  return json({ draft: updated[0] });
}
