import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";

const FOOTER_LINKS = [
  { href: "/ready-papers", label: "Ready Papers" },
  { href: "/e-sheet", label: "E-Sheet 2027" },
  { href: "/practice", label: "Take Mock" },
  { href: "/resources", label: "Resources" },
  { href: "/pricing", label: "Pricing" },
  { href: "/signup", label: "Create academy" },
  { href: "/dashboard", label: "Dashboard" },
];

export function LandingFooter() {
  return (
    <footer className="max-w-full overflow-x-hidden border-t border-[var(--th-border)] bg-[var(--th-surface)]">
      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="max-w-sm">
          <BrandMark href="/" />
          <p className="mt-3 text-sm leading-6 text-[var(--th-text-2)]">
            Exam papers, timed mocks, and academic tools for Pakistani and GCC schools, academies, and teachers.
          </p>
        </div>
        <nav className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {FOOTER_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="nav-link px-2 py-1">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-[var(--th-border)]">
        <p className="mx-auto max-w-7xl px-4 py-4 text-xs text-[var(--th-text-2)] sm:px-6">
          Miqyas Pro · Portable PostgreSQL · EN · UR · AR
        </p>
      </div>
    </footer>
  );
}
