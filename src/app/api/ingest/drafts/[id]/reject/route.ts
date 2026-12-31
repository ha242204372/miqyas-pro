import { eq } from "drizzle-orm";
import { db } from "@/db";
import { aiQuestionDrafts } from "@/db/schema";
import { error, json, withImporter } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const draft = (await db.select().from(aiQuestionDrafts).where(eq(aiQuestionDrafts.id, id)).limit(1))[0];
  if (!draft) return error("Draft not found", 404);
  await db.update(aiQuestionDrafts).set({ status: "rejected" }).where(eq(aiQuestionDrafts.id, id));
  return json({ ok: true });
}
