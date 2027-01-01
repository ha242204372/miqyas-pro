"use client";

import Link from "next/link";
import { useState } from "react";
import { BOARD_TABS } from "@/lib/landing-content";

export function BoardExamTabs() {
  const [tab, setTab] = useState<(typeof BOARD_TABS)[number]["id"]>("pakistan");
  const active = BOARD_TABS.find((item) => item.id === tab) ?? BOARD_TABS[0];

  return (
    <section className="mx-auto w-full min-w-0 max-w-7xl overflow-x-hidden px-4 py-14 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Exam tracks</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--th-text)]">Pakistan Boards and GCC Exams</h2>
      <div className="mt-6 flex max-w-full flex-wrap rounded-full border border-[var(--th-border)] bg-[var(--th-surface)] p-1" role="tablist" aria-label="Exam tracks">
        {BOARD_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${
              tab === item.id ? "bg-[var(--th-accent)] text-white" : "text-[var(--th-text-2)]"
            }`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-6 grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {active.cards.map((card) => (
          <Link key={card.title} href={card.href} className="glass-panel block min-h-11 min-w-0 p-5">
            <h3 className="text-lg font-semibold text-[var(--th-text)]">{card.title}</h3>
            <p className="mt-2 text-sm leading-6 text-[var(--th-text-2)]">{card.body}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
