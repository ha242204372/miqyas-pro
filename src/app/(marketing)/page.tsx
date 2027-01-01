import Link from "next/link";
import { BoardExamTabs } from "@/components/BoardExamTabs";
import { HeroSlider } from "@/components/HeroSlider";
import { PricingPreview } from "@/components/PricingPreview";
import { ReadyJsonLd, siteUrl } from "@/components/ReadyJsonLd";
import { getSessionUser } from "@/lib/auth";
import { canImportQuestions } from "@/lib/import-roles";
import { BENTO_CARDS, COMPARISON_ROWS, LANDING_FAQS, WORKFLOW_STEPS } from "@/lib/landing-content";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Miqyas Pro — Exam papers, mocks, and academic tools for schools",
  description:
    "One bank, two outputs: print-ready board papers and instant online timed mocks for Pakistani and GCC schools, academies, and teachers.",
  alternates: { canonical: "/" },
};

export default async function LandingPage() {
  let signedIn = false;
  let role: string | null = null;
  try {
    const user = await getSessionUser();
    signedIn = Boolean(user);
    role = user?.role ?? null;
  } catch {
    signedIn = false;
  }
  const homeCards = BENTO_CARDS.filter((item) => item.href !== "/import" || role === null || canImportQuestions(role));
  const dashboardHref = signedIn ? "/dashboard" : "/login?next=/dashboard";
  const dashboardLabel = signedIn ? "Dashboard" : "Sign in";
  const signupHref = signedIn ? "/dashboard" : "/signup";
  const base = siteUrl();

  return (
    <main className="min-w-0 max-w-full overflow-x-hidden">
      <ReadyJsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: `${base}/` }],
        }}
      />
      <HeroSlider signedIn={signedIn} />
      <BoardExamTabs />

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">How it works</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Three steps from bank to classroom</h2>
          <div className="mt-8 grid min-w-0 gap-4 md:grid-cols-3">
            {WORKFLOW_STEPS.map((item) => (
              <article key={item.step} className="glass-panel min-w-0 p-5">
                <span
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-white ${
                    item.tone === "aqua"
                      ? "bg-[var(--th-accent-2)]"
                      : item.tone === "coral"
                        ? "bg-[var(--th-pop)] text-[var(--th-text)]"
                        : "bg-[var(--th-accent)]"
                  }`}
                >
                  {item.step}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[var(--th-text)]">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-7xl overflow-x-hidden px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">Why Miqyas Pro</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Built for academy exam weeks</h2>
        <div className="mt-8 grid min-w-0 gap-4 md:grid-cols-2">
          {homeCards.map((item, index) => (
            <Link
              key={item.href}
              href={item.href}
              className={`glass-panel block min-h-11 min-w-0 p-6 ${index === 0 ? "md:col-span-2" : ""}`}
            >
              <h3 className="text-xl font-semibold text-[var(--th-text)]">{item.title}</h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--th-text-2)]">{item.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto w-full min-w-0 max-w-7xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">Comparison</p>
          <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">
            Why Schools Switch to Miqyas Pro
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)]">
            Compare the workflows Miqyas Pro already ships with traditional paper tools and generic generators.
          </p>
          <div className="landing-compare mt-8 max-w-full min-w-0 overflow-x-auto rounded-2xl border border-[var(--th-border)]">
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

      <section id="smart-import" className="mx-auto w-full min-w-0 max-w-7xl overflow-x-hidden px-4 py-14 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Smart Import</p>
        <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">Bring your academy&apos;s own questions</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)]">
          Word, Excel/CSV and digital PDF come first. Review every extracted question, then save only what you approve into your private bank.
        </p>
        <div className="mt-8 grid min-w-0 gap-4 md:grid-cols-3">
          <article className="glass-panel p-5">
            <h3 className="text-lg font-semibold text-[var(--th-text)]">Word</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">Upload a .docx file and check each question beside the source snippet.</p>
          </article>
          <article className="glass-panel p-5">
            <h3 className="text-lg font-semibold text-[var(--th-text)]">Excel / CSV</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">Use the template or your own sheet. Rows stay mapped to chapter and answer.</p>
          </article>
          <article className="glass-panel p-5">
            <h3 className="text-lg font-semibold text-[var(--th-text)]">Digital PDF</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">Text-layer PDFs are read directly, with a crop of each question on the page.</p>
          </article>
        </div>
        <p className="mt-4 text-sm text-[var(--th-text-2)]">
          <span className="me-2 inline-flex rounded-full border border-dashed border-[#9d3729] px-2 py-0.5 text-xs font-bold text-[#9d3729]">Experimental</span>
          Scanned PDF and photos. Most text may need fixing. Check every question and option against the original.
        </p>
        {role === null || canImportQuestions(role) ? (
          <Link href={signedIn ? "/import" : "/login?next=/import"} className="btn-primary mt-6 inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
            Open Smart Import
          </Link>
        ) : null}
      </section>

      <PricingPreview />

      <section className="bg-[var(--th-surface)] py-14">
        <div className="mx-auto w-full min-w-0 max-w-3xl px-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent-2)]">FAQ</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Questions schools ask first</h2>
          <div className="mt-8 space-y-3">
            {LANDING_FAQS.map((item) => (
              <details key={item.question} className="landing-faq rounded-2xl border border-[var(--th-border)] bg-[var(--th-bg)] px-4 py-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center text-base font-semibold text-[var(--th-text)]">
                  {item.question}
                </summary>
                <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-7xl overflow-x-hidden px-4 py-14 sm:px-6">
        <div className="landing-cta max-w-full rounded-[1.5rem] px-6 py-10 text-white sm:px-10">
          <h2 className="max-w-2xl text-3xl font-bold tracking-tight">Ready to modernize your academy&apos;s exam workflow?</h2>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-white/90">
            Open the institute console for live metrics and paper building, or try public ready papers before you sign in.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/ready-papers" className="btn-primary inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
              Browse Ready Papers
            </Link>
            <Link href="/practice" className="btn-emerald inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
              Take a Timed Mock
            </Link>
            <Link href={signupHref} className="btn-ghost landing-hero-secondary inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
              {signedIn ? "Dashboard" : "Create academy"}
            </Link>
            {!signedIn ? (
              <Link href={dashboardHref} className="btn-ghost landing-hero-secondary inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
                {dashboardLabel}
              </Link>
            ) : null}
          </div>
        </div>
      </section>
    </main>
  );
}
