"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { PublicAuthLink } from "@/components/PublicAuthLink";

const LINKS = [
  { href: "/pakistan", label: "Pakistan" },
  { href: "/gcc", label: "GCC" },
  { href: "/e-sheet", label: "E-Sheet 2027" },
  { href: "/ready-papers", label: "Ready Papers" },
  { href: "/practice", label: "Free Practice" },
  { href: "/tools", label: "Teacher Tools" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <header className="app-header no-print sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <BrandMark href="/ready-papers" />
          <nav className="hidden items-center gap-1 text-sm lg:flex">
            {LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="nav-link px-3 py-1.5">
                {item.label}
              </Link>
            ))}
            <LanguageSwitch compact />
            <PublicAuthLink />
          </nav>
          <div className="flex items-center gap-2 lg:hidden">
            <PublicAuthLink />
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu size={18} />
              Menu
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-[color-mix(in_srgb,var(--th-text)_28%,transparent)]" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="glass-drawer absolute end-0 top-0 flex h-full w-[min(100%,20rem)] flex-col">
            <div className="flex items-center justify-between border-b border-[var(--th-border)] px-4 py-3">
              <BrandMark href="/ready-papers" compact />
              <button type="button" className="btn-ghost rounded-full p-2" onClick={() => setOpen(false)} aria-label="Close menu">
                <X size={18} />
              </button>
            </div>
            <nav className="flex flex-col gap-1 p-3">
              {LINKS.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className="nav-link px-3 py-2.5 text-sm">
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-[var(--th-border)] p-4">
              <LanguageSwitch compact />
              <PublicAuthLink />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
