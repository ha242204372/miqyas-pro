import Link from "next/link";
import { PAKISTAN_PLANS, POSITIONING, PRICING_NOTE } from "@/lib/marketing-pricing";

export default function PakistanLandingPage() {
  return (
    <div className="app-canvas min-h-screen">
      <header className="app-header sticky top-0 z-30 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href="/pakistan" className="font-bold text-[var(--th-text)]">Miqyas Pro Pakistan</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <Link href="/ready-papers" className="btn-ghost px-3 py-1.5">Ready Papers</Link>
            <Link href="/demo" className="btn-ghost px-3 py-1.5">Public demo</Link>
            <Link href="/guides/cambridge-o-a-level-paper-generator" className="btn-ghost px-3 py-1.5">Guides</Link>
            <Link href="/gcc" className="btn-ghost px-3 py-1.5">GCC</Link>
            <Link href="/login" className="btn-primary px-3 py-1.5">Enter the app</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <section className="glass-panel p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent-2)]">Pakistan boards</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--th-text)]">{POSITIONING}</h1>
          <p className="mt-3 max-w-3xl text-sm text-[var(--th-text-2)]">
            Build PTB and FBISE papers with English and Urdu, then publish the same bank as a timed online mock.
            No account is needed for the public demo, the sample paper PDFs, or the E-Sheet PDF.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/ready-papers" className="btn-primary px-4 py-2 text-sm">Browse ready papers</Link>
            <Link href="/ready-papers/ptb/9th-class/biology" className="btn-emerald px-4 py-2 text-sm">PTB 9th Biology papers</Link>
            <Link href="/demo" className="btn-ghost px-4 py-2 text-sm">Open the combined demo</Link>
            <Link href="/login" className="btn-ghost px-4 py-2 text-sm">Start self-serve</Link>
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--th-accent)]">Sample papers</p>
            <h2 className="mt-1 text-2xl font-bold text-[var(--th-text)]">Download Sets A–D paper PDFs</h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--th-text-2)]">
              PTB Class 9 Physics dual-medium samples in Set A, Set B, Set C, and Set D order. No login required.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(["A", "B", "C", "D"] as const).map((setLabel) => (
              <a key={setLabel} className="glass-panel block p-5" href={`/api/public/samples/paper?region=pk&set=${setLabel}`}>
                <p className="text-xs uppercase text-[var(--th-accent)]">No login</p>
                <h3 className="mt-1 text-lg font-semibold text-[var(--th-text)]">Download Set {setLabel} paper PDF</h3>
                <p className="mt-2 text-sm text-[var(--th-text-2)]">The same sample paper with Set {setLabel} order.</p>
              </a>
            ))}
          </div>
          <a className="glass-panel block p-5" href="/api/public/samples/e-sheet">
            <p className="text-xs uppercase text-[var(--th-accent)]">No login</p>
            <h3 className="mt-1 text-lg font-semibold text-[var(--th-text)]">Download E-Sheet PDF</h3>
            <p className="mt-2 text-sm text-[var(--th-text-2)]">Punjab Boards E-Sheet 2027 sample sheet.</p>
          </a>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <Link href="/guides/cambridge-o-a-level-paper-generator" className="glass-panel block p-5">
            <h2 className="text-lg font-semibold text-[var(--th-text)]">Cambridge O/A Level paper generator</h2>
            <p className="mt-2 text-sm text-[var(--th-text-2)]">Dated comparison notes from the 23–24 Dec 2026 research.</p>
          </Link>
          <Link href="/guides/qudurat-mock-exam-for-schools" className="glass-panel block p-5">
            <h2 className="text-lg font-semibold text-[var(--th-text)]">Qudurat mock exam for schools</h2>
            <p className="mt-2 text-sm text-[var(--th-text-2)]">School and center positioning, with dated public claims.</p>
          </Link>
          <Link href="/guides/bise-e-sheet-2027" className="glass-panel block p-5">
            <h2 className="text-lg font-semibold text-[var(--th-text)]">BISE E-Sheet 2027</h2>
            <p className="mt-2 text-sm text-[var(--th-text-2)]">Guide to the public E-Sheet sample and dated competitor notes.</p>
          </Link>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-[var(--th-text)]">Pakistan pricing</h2>
          <p className="mt-2 text-sm text-[var(--th-warn)]">{PRICING_NOTE}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {PAKISTAN_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-[var(--th-accent-2)]">{plan.name}</p>
                <ul className="mt-2 space-y-1">
                  {plan.prices.map((price) => (
                    <li key={price} className="text-xl font-bold text-[var(--th-text)]">{price}</li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-[var(--th-text-2)]">{plan.audience}</p>
                <ul className="mt-3 space-y-1 text-sm text-[var(--th-text-2)]">
                  {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
                </ul>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
