"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Category = "All" | "Paper Schemes" | "Ready Papers" | "Planners" | "Printables";

type ResourceCard = {
  title: string;
  body: string;
  href: string;
  category: Exclude<Category, "All">;
  cta: string;
};

const CARDS: ResourceCard[] = [
  {
    title: "Paper Pairing Schemes & Smart Syllabus (ALP)",
    body: "Official PTB pairing and ALP summaries for board-pattern papers, SLOs, and chapter weightage.",
    href: "/syllabi",
    category: "Paper Schemes",
    cta: "Open syllabi",
  },
  {
    title: "PTB Class 9 Biology pairing",
    body: "Ready pairing view for 9th Biology with chapter tests, halves, and full-book papers.",
    href: "/ready-papers/ptb/9th-class/biology",
    category: "Paper Schemes",
    cta: "Open Biology papers",
  },
  {
    title: "Ready-Made Papers",
    body: "Launch verified board, class, and subject papers from the Miqyas Pro bank.",
    href: "/ready-papers",
    category: "Ready Papers",
    cta: "Browse ready papers",
  },
  {
    title: "OMR & E-Sheet Downloads",
    body: "Printable 2027 e-sheets and OMR practice for Punjab board-style exams.",
    href: "/e-sheet",
    category: "Printables",
    cta: "Open e-sheet studio",
  },
  {
    title: "Syllabus Planner",
    body: "Spread catalog chapters across 12–36 teaching weeks with built-in test milestones.",
    href: "/syllabus-planner",
    category: "Planners",
    cta: "Plan the syllabus",
  },
  {
    title: "Exam Date Sheet",
    body: "Generate a black-on-white A4 date sheet with English, Urdu, or dual headers.",
    href: "/date-sheet",
    category: "Printables",
    cta: "Build a date sheet",
  },
  {
    title: "Revision Planner",
    body: "Countdown planner with concept review, MCQ practice, and timed half/full-book mocks.",
    href: "/revision-planner",
    category: "Planners",
    cta: "Start revision",
  },
  {
    title: "Certificates Studio",
    body: "English, Urdu Nastaleeq, and dual certificates with CSV bulk print and PDF.",
    href: "/certificates",
    category: "Printables",
    cta: "Open certificates",
  },
  {
    title: "Text-to-Paper",
    body: "Paste bilingual questions and assemble a paper without any AI calls.",
    href: "/text-to-paper",
    category: "Planners",
    cta: "Paste questions",
  },
  {
    title: "Paper Builder",
    body: "Assemble smart papers from the question bank, then export PDF, Word, or Sets A–D.",
    href: "/builder",
    category: "Planners",
    cta: "Open builder",
  },
];

const TABS: Category[] = ["All", "Paper Schemes", "Ready Papers", "Planners", "Printables"];

export function ResourcesHub() {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Category>("All");

  const cards = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return CARDS.filter((card) => {
      if (tab !== "All" && card.category !== tab) return false;
      if (!needle) return true;
      return `${card.title} ${card.body} ${card.category}`.toLowerCase().includes(needle);
    });
  }, [query, tab]);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">TutorsHubs academic suite</p>
        <h1 className="text-2xl font-bold">Academic Resources Hub</h1>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          Verified pairing schemes, ready papers, printables, and teacher planners in one place.
        </p>
      </div>

      <div className="glass-panel space-y-3 p-4">
        <input
          className="w-full rounded-xl px-3 py-2"
          placeholder="Search resources"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={tab === item ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {cards.map((card) => (
          <article key={card.href + card.title} className="glass-card p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--th-accent-2)]">{card.category}</p>
            <h2 className="mt-1 text-lg font-semibold">{card.title}</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">{card.body}</p>
            <Link href={card.href} className="btn-primary mt-3 inline-flex px-3 py-1.5 text-sm">
              {card.cta}
            </Link>
          </article>
        ))}
      </div>
      {!cards.length ? <p className="text-sm text-[var(--th-text-2)]">No resources match that search.</p> : null}
    </div>
  );
}
