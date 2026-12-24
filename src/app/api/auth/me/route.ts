import { getSessionUser } from "@/lib/auth";
import { error, json } from "@/lib/http";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return error("Please sign in", 401);
  return json({ user });
}
