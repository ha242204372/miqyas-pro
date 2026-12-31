import { json } from "@/lib/http";
import { readFreeQuotaStatus } from "@/lib/free-quota";

export async function GET() {
  return json(await readFreeQuotaStatus());
}
