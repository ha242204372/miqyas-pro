import { LandingFooter } from "@/components/LandingFooter";
import { PublicHeader } from "@/components/PublicHeader";

export const metadata = {
  title: "Create your academy — Miqyas Pro",
  description: "Start a Miqyas Pro academy trial.",
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-canvas min-h-screen min-w-0 max-w-full overflow-x-hidden">
      <PublicHeader />
      {children}
      <LandingFooter />
    </div>
  );
}
