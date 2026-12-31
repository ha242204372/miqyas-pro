import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { canImportQuestions } from "@/lib/import-roles";

export default async function IngestRedirectPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canImportQuestions(user.role)) redirect("/dashboard");
  redirect("/import");
}
