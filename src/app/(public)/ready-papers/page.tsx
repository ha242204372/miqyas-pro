import Link from "next/link";
import { ReadyJsonLd, siteUrl } from "@/components/ReadyJsonLd";
import { listReadyCatalog } from "@/lib/ready-papers";

export const metadata = {
  title: "Ready Papers · Miqyas Pro",
  description: "Browse board, class, and subject ready papers built from the verified Miqyas Pro question bank.",
  alternates: { canonical: "/ready-papers" },
};

export default async function ReadyPapersPage() {
  const catalog = await listReadyCatalog();
  const base = siteUrl();
  return (
    <div className="space-y-6">
      <ReadyJsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${base}/` },
              { "@type": "ListItem", position: 2, name: "Ready Papers", item: `${base}/ready-papers` },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "Do I need an account to preview a ready paper?",
                acceptedAnswer: { "@type": "Answer", text: "No. Ready paper preview, print, and PDF download are public." },
              },
              {
                "@type": "Question",
                name: "Where do the questions come from?",
                acceptedAnswer: { "@type": "Answer", text: "Each ready paper is assembled from the verified Miqyas Pro question bank." },
              },
            ],
          },
        ]}
      />
      <section className="glass-panel p-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Public library</p>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">PTB featured</span>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">E-Sheet 2027</span>
        </div>
        <h1 className="mt-1 text-3xl font-bold text-[var(--th-text)]">Ready papers</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--th-text-2)]">Choose a board, then a class and subject. Every paper is assembled from real bank questions and can be previewed without an account.</p>
        <Link href="/ready-papers/ptb/9th-class/biology" className="btn-emerald mt-4 inline-flex px-4 py-2 text-sm">Open PTB 9th Class Biology</Link>
      </section>
      <div className="space-y-4">
        {catalog.map((board) => (
          <section key={board.curriculumSlug} className="glass-panel p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-[var(--th-accent-2)]">{board.curriculumSlug}</p>
                <h2 className="text-2xl font-semibold text-[var(--th-text)]">{board.boardLabel}</h2>
                {board.curriculumSlug === "ptb" ? <span className="th-pop-pill mt-2 px-2.5 py-0.5 text-xs">Popular board</span> : null}
              </div>
              <Link href={board.href} className="btn-ghost px-3 py-1.5 text-sm">{board.paperCount} papers</Link>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {board.grades.map((grade) => (
                <Link key={grade.classSlug} href={grade.href} className="rounded-2xl border border-[color-mix(in_srgb,var(--th-highlight)_42%,var(--th-border))] bg-[var(--th-surface)] p-4 hover:border-[var(--th-highlight)] hover:bg-[var(--th-highlight-soft)]">
                  <p className="text-lg font-semibold text-[var(--th-text)]">{grade.gradeName}</p>
                  <p className="text-sm text-[var(--th-text-2)]">{grade.subjectCount} subjects · {grade.paperCount} papers · {grade.questionCount} questions</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
