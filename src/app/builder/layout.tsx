import { AppShell } from "@/components/AppShell";
import { PublicHeader } from "@/components/PublicHeader";
import { getSessionUser } from "@/lib/auth";

export default async function BuilderLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user) return <AppShell>{children}</AppShell>;
  return (
    <div className="app-canvas min-h-screen">
      <PublicHeader />
      <main className="mx-auto min-w-0 max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
