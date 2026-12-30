import Link from "next/link";
import { HeroSlider } from "@/components/HeroSlider";
import { getSessionUser } from "@/lib/auth";
import {
  AUDIENCE_CARDS,
  COMPARISON_ROWS,
  LANDING_FAQS,
  LANDING_PRICING,
  QUICK_LINKS,
  WORKFLOW_STEPS,
} from "@/lib/landing-content";
import { PRICING_NOTE } from "@/lib/marketing-pricing";
import { formatStat, loadPlatformStats } from "@/lib/platform-stats";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Miqyas Pro — Exam papers, mocks, and academic tools for schools",
  description:
    "Business platform for Pakistani and GCC schools, coaching academies, and teachers: board-pattern A4 papers, ready papers, timed CBT mocks, and a complete academic suite.",
  alternates: { canonical: "/" },
};

export default async function LandingPage() {
  let signedIn = false;
  try {
    signedIn = Boolean(await getSessionUser());
  } catch {
    signedIn = false;
  }
  const stats = await loadPlatformStats();
  const dashboardHref = signedIn ? "/dashboard" : "/login?next=/dashboard";
  const dashboardLabel = signedIn ? "Open Dashboard" : "Open Dashboard / Sign in";

  return (
    <main className="min-w-0">
      <HeroSlider signedIn={signedIn} />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Business platform</p>
        <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">
          Built for Schools, Academies & Educators
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)] sm:text-base">
          Miqyas Pro is an exam and academic platform for Pakistani and GCC schools, coaching academies, teachers, and
          education groups. Prepare PTB, FBISE, and Cambridge IGCSE/O-Level work in English, Urdu, and Arabic, then print
          papers or launch timed mocks from the same bank.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {AUDIENCE_CARDS.map((card) => (
            <article key={card.title} className="glass-panel p-5">
              <h3 className="text-lg font-semibold text-[var(--th-text)]">{card.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{card.body}</p>
            </article>
          ))}
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Verified Questions", value: formatStat(stats.questions) },
            { label: "Ready Papers", value: formatStat(stats.readyPapers) },
            { label: "Paper outputs", value: "Sets A–D + OMR" },
            { label: "Media", value: "EN · UR · AR" },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface)] px-4 py-4">
              <p className="text-2xl font-bold text-[var(--th-accent)]">{item.value}</p>
              <p className="mt-1 text-sm text-[var(--th-text-2)]">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">Comparison</p>
          <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">
            Why Schools Switch to Miqyas Pro
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)]">
            Compare the workflows Miqyas Pro already ships with traditional paper tools and generic generators.
          </p>
          <div className="landing-compare mt-8 overflow-x-auto rounded-2xl border border-[var(--th-border)]">
            <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[var(--th-accent)] text-white">
                  <th className="px-4 py-3 font-semibold">Capability</th>
                  <th className="px-4 py-3 font-semibold">Miqyas Pro</th>
                  <th className="px-4 py-3 font-semibold">Traditional paper tools / generic generators</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability} className="border-t border-[var(--th-border)] bg-[var(--th-surface)]">
                    <th className="px-4 py-3 align-top font-semibold text-[var(--th-text)]">{row.capability}</th>
                    <td className="px-4 py-3 align-top text-[var(--th-accent-2)]">{row.miqyas}</td>
                    <td className="px-4 py-3 align-top text-[var(--th-text-2)]">{row.traditional}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Workflow</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Three steps from bank to classroom</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => (
            <article key={item.step} className="glass-panel p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--th-accent)] text-sm font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-[var(--th-text)]">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">Quick access</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Open the tools your academy uses this week</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {QUICK_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="glass-panel block p-5 hover:border-[var(--th-highlight)]">
                <h3 className="text-lg font-semibold text-[var(--th-text)]">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{item.body}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Pricing preview</p>
        <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">
          Schools & Academies Pricing Preview
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)]">
          Transparent planning prices in PKR, SAR, and AED for free teacher access, academy seats, and school networks.
        </p>
        <p className="mt-2 text-sm text-[var(--th-text-2)]">{PRICING_NOTE}</p>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {LANDING_PRICING.map((plan, index) => (
            <article
              key={plan.name}
              className={`glass-panel flex h-full flex-col p-5 ${index === 1 ? "ring-2 ring-[var(--th-highlight)]" : ""}`}
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--th-accent-2)]">{plan.name}</p>
              <ul className="mt-3 space-y-1">
                {plan.prices.map((price) => (
                  <li key={price} className="text-lg font-bold text-[var(--th-text)]">
                    {price}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm leading-6 text-[var(--th-text-2)]">{plan.audience}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-[var(--th-text)]">
                {plan.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">FAQ</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Questions schools ask first</h2>
          <div className="mt-8 space-y-3">
            {LANDING_FAQS.map((item) => (
              <details key={item.question} className="landing-faq rounded-2xl border border-[var(--th-border)] bg-[var(--th-bg)] px-4 py-3">
                <summary className="cursor-pointer list-none text-base font-semibold text-[var(--th-text)]">
                  {item.question}
                </summary>
                <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="landing-cta rounded-[1.5rem] px-6 py-10 text-white sm:px-10">
          <h2 className="max-w-2xl text-3xl font-bold tracking-tight">Ready to modernize your academy&apos;s exam workflow?</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/82">
            Open the institute console for live metrics and paper building, or try public ready papers before you sign in.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={dashboardHref} className="btn-primary px-4 py-2.5 text-sm">
              {dashboardLabel}
            </Link>
            <Link href="/ready-papers" className="btn-ghost landing-hero-secondary px-4 py-2.5 text-sm">
              Try Ready Papers Free
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
