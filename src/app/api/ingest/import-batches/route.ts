import { canImportQuestions, listImportBatches } from "@/lib/import-batch";
import { error, json, withUser } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (!canImportQuestions(auth.user.role)) return error("Only staff can view import history.", 403);
  return json({ batches: await listImportBatches() });
}
