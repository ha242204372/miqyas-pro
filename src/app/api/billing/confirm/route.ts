import { confirmPayment } from "@/lib/account-status";
import { error, json, readJson, rejectBadUuid, withUser } from "@/lib/http";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{ instituteId?: string }>(request);
  if (parsed.response) return parsed.response;
  const instituteId = String(parsed.data.instituteId ?? "");
  const badId = rejectBadUuid(instituteId);
  if (badId) return badId;
  const result = await confirmPayment(auth.user, instituteId);
  if ("error" in result) return error(result.error ?? "Confirm failed", result.status);
  return json({ account: result.account });
}
