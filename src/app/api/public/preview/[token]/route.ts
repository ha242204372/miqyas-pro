import { readPaperPreview } from "@/lib/paper-preview-store";
import { error, json } from "@/lib/http";

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const paper = readPaperPreview(token);
  if (!paper) return error("Preview expired", 404);
  return json({ paper });
}
