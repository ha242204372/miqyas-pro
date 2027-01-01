"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { PublicAuthLink } from "@/components/PublicAuthLink";

const LINKS = [
  { href: "/ready-papers", label: "Ready Papers" },
  { href: "/e-sheet", label: "E-Sheet 2027" },
  { href: "/practice", label: "Take Mock" },
  { href: "/resources", label: "Resources" },
  { href: "/#pricing", label: "Pricing" },
];

export function PublicHeader() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <header className="app-header no-print sticky top-0 z-30 max-w-full overflow-x-hidden">
        <div className="mx-auto flex w-full min-w-0 max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-3 sm:px-4">
          <div className="min-w-0 shrink">
            <BrandMark href="/" />
          </div>
          <nav className="hidden min-w-0 flex-1 items-center justify-end gap-1 text-sm xl:flex">
            {LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="nav-link inline-flex min-h-11 items-center whitespace-nowrap px-2.5 py-2">
                {item.label}
              </Link>
            ))}
            <LanguageSwitch compact />
            <PublicAuthLink />
            <Link href="/builder" className="btn-primary inline-flex min-h-11 items-center whitespace-nowrap px-3 py-2 text-sm">
              Create Paper
            </Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2 xl:hidden">
            <PublicAuthLink />
            <button
              type="button"
              className="btn-ghost inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-3 py-2 text-sm"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
              Menu
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <div className="fixed inset-0 z-40 xl:hidden">
          <button className="absolute inset-0 bg-[color-mix(in_srgb,var(--th-text)_28%,transparent)]" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="glass-drawer absolute end-0 top-0 flex h-full w-[min(100%,20rem)] flex-col">
            <div className="flex items-center justify-between border-b border-[var(--th-border)] px-4 py-3">
              <BrandMark href="/" compact />
              <button
                type="button"
                className="btn-ghost inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2"
                onClick={() => setOpen(false)}
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="flex flex-col gap-1 p-3">
              {LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="nav-link inline-flex min-h-11 items-center px-3 py-2.5 text-sm"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-auto space-y-3 border-t border-[var(--th-border)] p-4">
              <LanguageSwitch compact />
              <Link href="/builder" onClick={() => setOpen(false)} className="btn-primary inline-flex min-h-11 w-full items-center justify-center px-3 py-2 text-sm">
                Create Paper
              </Link>
              <PublicAuthLink />
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}
