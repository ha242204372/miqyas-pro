import { getSessionUser } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";
import { json } from "@/lib/http";

export async function GET() {
  const user = await getSessionUser();
  const catalog = await loadCatalog(user?.instituteId ?? null);
  return json({ catalog });
}
