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
  X,
} from "lucide-react";
import { useState } from "react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/builder", label: "Paper Builder", icon: FileStack },
  { href: "/papers", label: "Saved Papers", icon: ClipboardList },
  { href: "/mock", label: "Mock Exams", icon: Timer },
  { href: "/questions", label: "Question Bank", icon: BookOpen },
  { href: "/ingest", label: "Book & Image Ingest", icon: ScanText },
  { href: "/syllabi", label: "ALP & Blueprints", icon: Library },
  { href: "/e-sheet", label: "E-Sheet 2027", icon: ClipboardList },
  { href: "/ready-papers", label: "Ready Papers", icon: FileStack },
  { href: "/practice", label: "Free Practice", icon: Timer },
  { href: "/tools", label: "Teacher Tools", icon: BookOpen },
  { href: "/school", label: "School Portal", icon: Library },
  { href: "/settings", label: "White-Label", icon: ClipboardList },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {NAV.map((item) => {
        const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active ? "nav-pill-active" : "text-slate-200 hover:bg-white/8"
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
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-slate-950/45 px-4 py-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="rounded-lg border border-white/15 p-2 text-white"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <span className="font-semibold text-white">Miqyas Pro</span>
        </div>
        <span className="rounded-full border border-white/15 bg-white/8 px-2 py-1 text-xs font-medium text-emerald-200">
          EN / AR / UR
        </span>
      </header>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-slate-950/70" onClick={() => setOpen(false)} />
          <aside className="glass-drawer absolute left-0 top-0 h-full w-[min(100%,18rem)]">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <strong>Miqyas Pro</strong>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[250px_1fr]">
        <aside className="no-print sticky top-0 hidden h-screen border-r border-white/10 bg-slate-950/35 backdrop-blur-xl lg:flex lg:flex-col">
          <div className="border-b border-white/10 px-5 py-5">
            <div className="text-lg font-bold tracking-tight text-white">Miqyas Pro</div>
            <p className="mt-1 text-xs text-slate-300">Pakistan + GCC assessment suite</p>
            <div className="mt-3 flex gap-1.5 text-[10px] font-semibold tracking-wide">
              <span className="rounded-full border border-white/15 px-2 py-0.5 text-slate-100">EN</span>
              <span className="rounded-full border border-white/15 px-2 py-0.5 text-slate-100">AR</span>
              <span className="rounded-full border border-white/15 px-2 py-0.5 text-slate-100">UR</span>
            </div>
          </div>
          {nav}
          <div className="mt-auto p-3">
            <button
              type="button"
              onClick={logout}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-200 hover:bg-white/8"
            >
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </aside>
        <main className="min-w-0 px-4 py-5 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
