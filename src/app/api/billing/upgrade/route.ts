import { submitUpgrade } from "@/lib/account-status";
import { error, json, readJson, withUser } from "@/lib/http";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  if (auth.user.role === "student") return error("Students cannot open billing.", 403);
  const parsed = await readJson<{ planId?: string; paymentReference?: string; amount?: string }>(request);
  if (parsed.response) return parsed.response;
  const result = await submitUpgrade(auth.user, {
    planId: String(parsed.data.planId ?? ""),
    paymentReference: String(parsed.data.paymentReference ?? ""),
    amount: String(parsed.data.amount ?? ""),
  });
  if ("error" in result) return error(result.error ?? "Upgrade failed", result.status);
  return json({ account: result.account });
}
