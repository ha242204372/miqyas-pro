import { listImportBatches } from "@/lib/import-batch";
import { error, json, withImporter } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  return json({ batches: await listImportBatches() });
}
