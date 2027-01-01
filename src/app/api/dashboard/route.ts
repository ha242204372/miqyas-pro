import { json, withUser } from "@/lib/http";
import { loadDashboardData } from "@/lib/dashboard-data";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  return json(await loadDashboardData(auth.user));
}
