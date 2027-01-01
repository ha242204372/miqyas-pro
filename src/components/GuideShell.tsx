import Link from "next/link";
import type { ReactNode } from "react";

export function GuideShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="app-canvas min-h-screen">
      <header className="border-b border-white/10 px-4 py-4">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <Link href="/pakistan" className="font-bold text-white">Miqyas Pro guides</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <Link href="/pakistan" className="btn-ghost px-3 py-1.5">Pakistan</Link>
            <Link href="/gcc" className="btn-ghost px-3 py-1.5">GCC</Link>
            <Link href="/demo" className="btn-ghost px-3 py-1.5">Public demo</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
        <article className="glass-panel space-y-4 p-6 text-sm text-slate-200">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">Public guide · claims dated 23–24 Dec 2026</p>
          <h1 className="text-3xl font-bold text-white">{title}</h1>
          {children}
        </article>
      </main>
    </div>
  );
}
