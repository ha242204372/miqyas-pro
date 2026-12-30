import { loadCatalog } from "@/lib/catalog";
import { json } from "@/lib/http";

export async function GET() {
  const catalog = await loadCatalog();
  return json({ catalog });
}
