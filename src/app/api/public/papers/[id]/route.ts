import { getPaperById } from "@/lib/papers";
import { error, json } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const paper = await getPaperById(id);
  if (!paper) return error("Paper not found", 404);
  return json({ paper });
}
