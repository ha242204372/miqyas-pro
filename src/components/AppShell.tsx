"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ClipboardList,
  FileStack,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanText,
  Timer,
  Library,
  Award,
  CalendarDays,
  BookMarked,
  FolderOpen,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { AccountStatusPill } from "@/components/account/AccountStatusPill";
import { GuideResumeChip } from "@/components/guide/SetupGuide";
import { canImportQuestions } from "@/lib/import-roles";
import { canReviewReports } from "@/lib/roles";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/builder", label: "Paper Builder", icon: FileStack },
  { href: "/text-to-paper", label: "Text-to-Paper", icon: ScanText },
  { href: "/papers", label: "Saved Papers", icon: ClipboardList },
  { href: "/mock", label: "Mock Exams", icon: Timer },
  { href: "/bank", label: "Question Bank", icon: BookOpen },
  { href: "/import", label: "Import questions", icon: ScanText },
  { href: "/reports", label: "Question reports", icon: ClipboardList },
  { href: "/upgrade", label: "Upgrade", icon: Award },
  { href: "/platform", label: "Platform", icon: Award },
  { href: "/syllabi", label: "ALP & Blueprints", icon: Library },
  { href: "/resources", label: "Resources Hub", icon: FolderOpen },
  { href: "/syllabus-planner", label: "Syllabus Planner", icon: BookMarked },
  { href: "/date-sheet", label: "Date Sheet", icon: CalendarDays },
  { href: "/revision-planner", label: "Revision Planner", icon: Timer },
  { href: "/certificates", label: "Certificates", icon: Award },
  { href: "/e-sheet", label: "E-Sheet 2027", icon: ClipboardList },
  { href: "/ready-papers", label: "Ready Papers", icon: FileStack },
  { href: "/practice", label: "Free Practice", icon: Timer },
  { href: "/tools", label: "Teacher Tools", icon: BookOpen },
  { href: "/school", label: "School Portal", icon: Library },
  { href: "/settings", label: "White-Label", icon: ClipboardList },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data) => setRole(data.user?.role ?? null))
      .catch(() => setRole(null));
  }, []);

  if (pathname === "/dashboard" || pathname === "/import") return <>{children}</>;

  const items = NAV.filter((item) => {
    if (item.href === "/import") return role !== null && canImportQuestions(role);
    if (item.href === "/reports") return role !== null && canReviewReports(role);
    if (item.href === "/upgrade") return role === "admin" || role === "sub_admin";
    if (item.href === "/platform") return role === "platform";
    return true;
  });

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`nav-link flex items-center gap-3 px-3 py-2.5 text-sm ${
              active ? "nav-link-active" : ""
            }`}
          >
            <Icon size={18} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="app-canvas">
      <header className="app-header app-shell-chrome no-print sticky top-0 z-30">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="btn-ghost rounded-full p-2 lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <BrandMark href="/" compact />
          </div>
          <nav className="hidden min-w-0 flex-1 items-center justify-center gap-1 2xl:flex">
            {items.slice(0, 6).map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link px-3 py-1.5 text-sm ${active ? "nav-link-active" : ""}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <GuideResumeChip />
            <AccountStatusPill />
            <LanguageSwitch compact />
            <button type="button" onClick={logout} className="btn-ghost hidden whitespace-nowrap px-3 py-1.5 text-sm md:inline-flex">
              Sign out
            </button>
            <Link href="/builder" className="btn-primary hidden whitespace-nowrap px-3 py-1.5 text-sm md:inline-flex">
              Build paper
            </Link>
            <button
              type="button"
              className="btn-ghost hidden rounded-full px-3 py-1.5 text-sm lg:inline-flex 2xl:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              Menu
            </button>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-40">
          <button className="absolute inset-0 bg-[color-mix(in_srgb,var(--th-text)_28%,transparent)]" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="glass-drawer absolute start-0 top-0 flex h-full w-[min(100%,20rem)] flex-col">
            <div className="flex items-center justify-between border-b border-[var(--th-border)] px-4 py-3">
              <BrandMark href="/" compact />
              <button type="button" className="btn-ghost rounded-full p-2" onClick={() => setOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
            <div className="space-y-1 border-t border-[var(--th-border)] p-3">
              <Link href="/builder" onClick={() => setOpen(false)} className="btn-primary w-full px-3 py-2 text-sm">
                Build paper
              </Link>
              <button
                type="button"
                onClick={logout}
                className="nav-link flex w-full items-center gap-2 px-3 py-2 text-sm"
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      <main className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
