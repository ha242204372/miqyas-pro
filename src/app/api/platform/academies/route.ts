import { listPlatformAcademies } from "@/lib/platform-academies";
import { error, json, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const result = await listPlatformAcademies(auth.user);
  if ("error" in result) return error(result.error ?? "Forbidden", result.status);
  return json(result);
}
