import { canImportQuestions, ImportBatchError, undoImportBatch } from "@/lib/import-batch";
import { error, json, withUser } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canImportQuestions(auth.user.role)) return error("Only staff can undo an import.", 403);
  const { id } = await context.params;
  try {
    return json(await undoImportBatch(id, auth.user.id));
  } catch (err) {
    if (err instanceof ImportBatchError) return error(err.message, err.status);
    const message = err instanceof Error ? err.message : "The import could not be undone.";
    return error(message, 400);
  }
}
