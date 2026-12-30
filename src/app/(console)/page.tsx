"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, FileStack, Timer } from "lucide-react";
import { DashboardHero3D } from "@/components/DashboardHero3D";
import { GlassCard3D } from "@/components/GlassCard3D";

type Dashboard = {
  institute: { name: string; city: string; country: string; plan: string; expiresAt: string };
  metrics: {
    questions: number;
    papers: number;
    mockExams: number;
    completedAttempts: number;
    quotaUsed: number;
    quotaMax: number;
    quotaPercent: number;
    daysRemaining: number;
  };
};

export default function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/dashboard")
      .then(async (r) => {
        const json = await r.json();
        if (!r.ok) throw new Error(json.error ?? "Failed to load dashboard");
        setData(json);
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) {
    return <p className="glass-panel p-4 text-[var(--th-danger)]">{error}</p>;
  }
  if (!data) return <p className="text-[var(--th-text-2)]">Loading live metrics…</p>;

  const cards = [
    { label: "Question bank", value: data.metrics.questions },
    { label: "Saved papers", value: data.metrics.papers },
    { label: "Published mocks", value: data.metrics.mockExams },
    { label: "Completed attempts", value: data.metrics.completedAttempts },
  ];

  return (
    <div className="space-y-6">
      <GlassCard3D className="p-5 sm:p-6" tilt>
        <div className="grid items-center gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Dashboard</p>
            <h1 className="mt-1 text-3xl font-bold text-[var(--th-text)]">{data.institute.name}</h1>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">
              {data.institute.city}, {data.institute.country} · {data.institute.plan.toUpperCase()} plan
            </p>
            <div className="mt-4 inline-flex rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface-2)] px-4 py-3 text-sm text-[var(--th-text)]">
              Subscription: <bdi dir="ltr"><strong className="mx-1 text-[var(--th-text)]">{data.metrics.daysRemaining}</strong> days remaining</bdi>
            </div>
          </div>
          <DashboardHero3D />
        </div>
      </GlassCard3D>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <GlassCard3D key={c.label} className="p-5">
            <p className="text-sm text-[var(--th-text-2)]">{c.label}</p>
            <p className="mt-2 text-3xl font-bold text-[var(--th-text)]">{c.value}</p>
          </GlassCard3D>
        ))}
      </div>

      <GlassCard3D className="p-5" tilt={false}>
        <div className="mb-2 flex items-center justify-between text-sm text-[var(--th-text-2)]">
          <span className="font-medium">Paper quota usage</span>
          <span>
            <bdi dir="ltr">{data.metrics.quotaUsed} / {data.metrics.quotaMax}</bdi>
          </span>
        </div>
        <div className="quota-track h-3 overflow-hidden rounded-full">
          <div className="quota-fill h-full rounded-full" style={{ width: `${Math.max(data.metrics.quotaPercent, 4)}%` }} />
        </div>
      </GlassCard3D>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/builder">
          <GlassCard3D className="h-full p-5">
            <span className="glass-icon-badge mb-3 text-[var(--th-accent)]">
              <FileStack size={18} />
            </span>
            <h2 className="text-lg font-semibold text-[var(--th-text)]">Create Exam Paper (PK & GCC)</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">Dual-medium A4 builder with KaTeX preview.</p>
          </GlassCard3D>
        </Link>
        <Link href="/mock">
          <GlassCard3D className="h-full p-5">
            <span className="glass-icon-badge mb-3 text-[var(--th-accent-2)]">
              <Timer size={18} />
            </span>
            <h2 className="text-lg font-semibold text-[var(--th-text)]">Launch Online Mock Exam</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">Timed runner with instant auto-grading.</p>
          </GlassCard3D>
        </Link>
        <Link href="/questions">
          <GlassCard3D className="h-full p-5">
            <span className="glass-icon-badge mb-3 text-[var(--th-text)]">
              <BookOpen size={18} />
            </span>
            <h2 className="text-lg font-semibold text-[var(--th-text)]">Browse Question Bank</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">Search Pakistan and GCC items in EN / UR / AR.</p>
          </GlassCard3D>
        </Link>
      </div>
    </div>
  );
}
