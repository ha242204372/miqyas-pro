import { LandingFooter } from "@/components/LandingFooter";
import { PublicHeader } from "@/components/PublicHeader";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-canvas min-h-screen overflow-x-clip">
      <PublicHeader />
      {children}
      <LandingFooter />
    </div>
  );
}
