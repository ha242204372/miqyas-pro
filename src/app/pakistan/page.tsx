import Link from "next/link";
import { PAKISTAN_PLANS, PRICING_NOTE } from "@/lib/marketing-pricing";

export default function PakistanLandingPage() {
  return (
    <div className="app-canvas min-h-screen">
      <header className="border-b border-white/10 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href="/pakistan" className="font-bold text-white">Miqyas Pro Pakistan</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <Link href="/gcc" className="btn-ghost px-3 py-1.5">GCC</Link>
            <Link href="/" className="btn-ghost px-3 py-1.5">Console</Link>
            <Link href="/login" className="btn-primary px-3 py-1.5">Enter the app</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <section className="glass-panel p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">Pakistan boards</p>
          <h1 className="mt-2 text-3xl font-bold text-white">Board papers, pairing schemes, and E-Sheets in one console</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-300">
            Build PTB and FBISE papers with English and Urdu, assemble official ALP counts, and download Set A and Set B as PDF.
            Teachers can open the console immediately. No account is needed to download the samples below.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/login" className="btn-primary px-4 py-2 text-sm">Start self-serve</Link>
            <Link href="/builder" className="btn-ghost px-4 py-2 text-sm">Open paper builder</Link>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <a className="glass-panel block p-5" href="/api/public/samples/paper?region=pk&set=A">
            <p className="text-xs uppercase text-indigo-200">No login</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Download Set A paper PDF</h2>
            <p className="mt-2 text-sm text-slate-300">PTB Class 9 Physics dual-medium sample.</p>
          </a>
          <a className="glass-panel block p-5" href="/api/public/samples/paper?region=pk&set=B">
            <p className="text-xs uppercase text-indigo-200">No login</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Download Set B paper PDF</h2>
            <p className="mt-2 text-sm text-slate-300">The same sample paper with Set B order.</p>
          </a>
          <a className="glass-panel block p-5" href="/api/public/samples/e-sheet">
            <p className="text-xs uppercase text-indigo-200">No login</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Download E-Sheet PDF</h2>
            <p className="mt-2 text-sm text-slate-300">Punjab Boards E-Sheet 2027 sample sheet.</p>
          </a>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-white">Pakistan pricing</h2>
          <p className="mt-2 text-sm text-amber-200">{PRICING_NOTE}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {PAKISTAN_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-emerald-200">{plan.name}</p>
                <p className="mt-2 text-2xl font-bold text-white">{plan.price}</p>
                <p className="text-sm text-slate-300">{plan.period}</p>
                <p className="mt-2 text-sm text-slate-200">{plan.audience}</p>
                <ul className="mt-3 space-y-1 text-sm text-slate-300">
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
