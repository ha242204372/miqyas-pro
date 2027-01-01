import { loadInstituteAccount } from "@/lib/account-status";
import { error, json, withUser } from "@/lib/http";
import { isStudent } from "@/lib/roles";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const account = await loadInstituteAccount(auth.user.instituteId);
  if (!account) return error("Not found.", 404);
  return json({
    account,
    role: auth.user.role,
    canUpgrade: auth.user.role === "admin" || auth.user.role === "sub_admin",
    student: isStudent(auth.user.role),
  });
}
