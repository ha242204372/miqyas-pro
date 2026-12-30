import { LandingFooter } from "@/components/LandingFooter";
import { PublicHeader } from "@/components/PublicHeader";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-canvas min-h-screen min-w-0 max-w-full overflow-x-hidden">
      <PublicHeader />
      {children}
      <LandingFooter />
    </div>
  );
}
