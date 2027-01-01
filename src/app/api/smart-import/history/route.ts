import { json, withImporter } from "@/lib/http";
import { listSmartImportHistory } from "@/lib/smart-import/history";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  return json({ batches: await listSmartImportHistory(auth.user.instituteId) });
}
