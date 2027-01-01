import { redirect } from "next/navigation";
import { ImportStudio } from "@/components/import/ImportStudio";
import { getSessionUser } from "@/lib/auth";
import { canImportQuestions } from "@/lib/import-roles";

export default async function ImportPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canImportQuestions(user.role)) redirect("/dashboard");
  return <ImportStudio />;
}
