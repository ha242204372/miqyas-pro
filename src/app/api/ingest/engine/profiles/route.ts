import { json, withUser } from "@/lib/http";
import { listProfiles } from "@/lib/ingest/profiles";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  return json({ profiles: listProfiles(), saved: false });
}
