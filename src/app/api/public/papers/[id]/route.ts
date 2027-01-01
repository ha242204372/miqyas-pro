import { getPaperById } from "@/lib/papers";
import { error, json, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id);
  if (!paper) return error("Paper not found", 404);
  return json({ paper });
}
