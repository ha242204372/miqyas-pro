import { eq } from "drizzle-orm";
import { db } from "@/db";
import { importBatches } from "@/db/schema";
import { ImportBatchError } from "@/lib/import-batch";
import { error, json, withImporter, rejectBadUuid } from "@/lib/http";
import { undoSmartImportBatch } from "@/lib/smart-import/save";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, ctx: Ctx) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const batch = (await db.select().from(importBatches).where(eq(importBatches.id, id)).limit(1))[0];
  if (!batch || (batch.instituteId && batch.instituteId !== auth.user.instituteId)) {
    return error("Import batch not found.", 404);
  }
  try {
    return json(await undoSmartImportBatch(id, auth.user.id));
  } catch (err) {
    if (err instanceof ImportBatchError) return error(err.message, err.status);
    return error(err instanceof Error ? err.message : "Undo failed.", 400);
  }
}
