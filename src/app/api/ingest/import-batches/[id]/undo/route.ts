import { ImportBatchError, undoImportBatch } from "@/lib/import-batch";
import { error, json, withImporter, rejectBadUuid } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const { id } = await context.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  try {
    return json(await undoImportBatch(id, auth.user.id));
  } catch (err) {
    if (err instanceof ImportBatchError) return error(err.message, err.status);
    const message = err instanceof Error ? err.message : "The import could not be undone.";
    return error(message, 400);
  }
}
