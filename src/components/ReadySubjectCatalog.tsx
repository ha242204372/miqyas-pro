"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ReadyCategory, ReadyPaperSummary } from "@/lib/ready-papers";

const CATEGORIES: { id: "all" | ReadyCategory; label: string }[] = [
  { id: "all", label: "All papers" },
  { id: "chapter", label: "Chapter-wise" },
  { id: "quarter", label: "Quarter Book" },
  { id: "half", label: "Half Book" },
  { id: "full", label: "Full Book" },
  { id: "board", label: "Board Pattern" },
];

export function ReadySubjectCatalog({
  papers,
  bankCount,
  chapterCount,
  boardLabel,
  gradeName,
  subjectName,
}: {
  papers: ReadyPaperSummary[];
  bankCount: number;
  chapterCount: number;
  boardLabel: string;
  gradeName: string;
  subjectName: string;
}) {
  const [category, setCategory] = useState<"all" | ReadyCategory>("all");
  const [query, setQuery] = useState("");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return papers.filter((paper) => {
      if (category !== "all" && paper.category !== category) return false;
      if (!needle) return true;
      return `${paper.title} ${paper.chapters.map((chapter) => chapter.name).join(" ")}`.toLowerCase().includes(needle);
    });
  }, [papers, category, query]);

  return (
    <div className="space-y-5">
      <section className="glass-panel overflow-hidden p-5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">{boardLabel} · {gradeName}</p>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Ready papers</span>
        </div>
        <h1 className="mt-1 text-3xl font-bold text-[var(--th-text)]">{subjectName} ready papers</h1>
        <p className="mt-2 max-w-2xl text-sm text-[var(--th-text-2)]">Built from the verified question bank. Preview, brand, print, and download without signing in.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface)] px-4 py-3">
            <p className="text-xs uppercase text-[var(--th-text-2)]">Question bank</p>
            <p className="text-2xl font-semibold text-[var(--th-text)]">{bankCount}</p>
          </div>
          <div className="rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface)] px-4 py-3">
            <p className="text-xs uppercase text-[var(--th-text-2)]">Chapters</p>
            <p className="text-2xl font-semibold text-[var(--th-text)]">{chapterCount}</p>
          </div>
          <div className="rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface)] px-4 py-3">
            <p className="text-xs uppercase text-[var(--th-text-2)]">Ready papers</p>
            <p className="text-2xl font-semibold text-[var(--th-text)]">{papers.length}</p>
          </div>
        </div>
      </section>

      <div className="glass-panel flex flex-wrap items-center gap-2 p-3">
        {CATEGORIES.map((item) => (
          <button key={item.id} type="button" onClick={() => setCategory(item.id)} className={category === item.id ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"}>
            {item.label}
          </button>
        ))}
        <input className="ml-auto min-w-48 flex-1 rounded-xl px-3 py-2 text-sm" placeholder="Search papers or chapters" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {CATEGORIES.filter((item) => item.id !== "all").map((section) => {
        const items = visible.filter((paper) => paper.category === section.id);
        if (!items.length) return null;
        return (
          <section key={section.id} id={section.id} className="space-y-3">
            <h2 className="text-lg font-semibold text-[var(--th-text)]">{section.label}</h2>
            <div className="grid gap-3 lg:grid-cols-2">
              {items.map((paper) => (
                <article key={paper.slug} className="glass-panel flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-wide text-[var(--th-accent-2)]">{section.label}</p>
                      <h3 className="text-lg font-semibold text-[var(--th-text)]">{paper.title}</h3>
                    </div>
                    <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-1 text-xs font-semibold text-[var(--th-accent)]">{paper.marks} marks</span>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-[var(--th-border)] px-2 py-1 text-[var(--th-text-2)]">{paper.questionCount} questions</span>
                    <span className="rounded-full border border-[var(--th-border)] px-2 py-1 text-[var(--th-text-2)]">{paper.durationMinutes} min</span>
                    <span className="rounded-full border border-[var(--th-accent-2)] px-2 py-1 text-[var(--th-accent-2)]">Dual EN + UR</span>
                    {paper.chapters.map((chapter) => (
                      <span key={chapter.id} className="rounded-full border border-[var(--th-border)] px-2 py-1 text-[var(--th-text-2)]">Ch. {chapter.number} {chapter.name}</span>
                    ))}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Link href={paper.href} className="btn-primary px-3 py-1.5 text-sm">Preview & Print</Link>
                    <a href={`/api/public/ready-papers/pdf?board=${paper.href.split("/")[2]}&class=${paper.href.split("/")[3]}&subject=${paper.href.split("/")[4]}&paper=${paper.slug}&mode=paper&medium=dual_en_ur&omr=1`} className="btn-ghost px-3 py-1.5 text-sm">PDF</a>
                    <Link href={`/practice?ready=${paper.href.replace("/ready-papers/", "")}`} className="btn-emerald px-3 py-1.5 text-sm">Timed Mock</Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {!visible.length ? <p className="text-sm text-[var(--th-text-2)]">No papers match this filter.</p> : null}
    </div>
  );
}
