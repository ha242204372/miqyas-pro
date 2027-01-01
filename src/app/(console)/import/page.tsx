import { redirect } from "next/navigation";
import { SmartImportStudio } from "@/components/smart-import/SmartImportStudio";
import { getSessionUser } from "@/lib/auth";
import { canImportQuestions } from "@/lib/import-roles";

export default async function ImportPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!canImportQuestions(user.role)) redirect("/dashboard");
  return <SmartImportStudio instituteName={user.instituteName} userName={user.fullName} role={user.role} />;
}
