import Link from "next/link";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-canvas min-h-screen">
      <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-slate-950/90 px-4 py-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href="/" className="font-bold text-white">
            Miqyas Pro
          </Link>
          <Link href="/pakistan" className="btn-ghost px-3 py-1.5">
            Pakistan
          </Link>
          <Link href="/gcc" className="btn-ghost px-3 py-1.5">
            GCC
          </Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <Link href="/e-sheet" className="btn-ghost px-3 py-1.5">
              E-Sheet 2027
            </Link>
            <Link href="/ready-papers" className="btn-ghost px-3 py-1.5">
              Ready Papers
            </Link>
            <Link href="/practice" className="btn-ghost px-3 py-1.5">
              Free Practice
            </Link>
            <Link href="/tools" className="btn-ghost px-3 py-1.5">
              Teacher Tools
            </Link>
            <Link href="/login" className="btn-primary px-3 py-1.5">
              Institute login
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
