"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, FileStack, Timer } from "lucide-react";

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
    return <p className="rounded-xl bg-rose-50 p-4 text-rose-700">{error}</p>;
  }
  if (!data) return <p className="text-slate-500">Loading live metrics…</p>;

  const cards = [
    { label: "Question bank", value: data.metrics.questions },
    { label: "Saved papers", value: data.metrics.papers },
    { label: "Published mocks", value: data.metrics.mockExams },
    { label: "Completed attempts", value: data.metrics.completedAttempts },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">Dashboard</p>
          <h1 className="text-2xl font-bold text-slate-900">{data.institute.name}</h1>
          <p className="text-sm text-slate-500">
            {data.institute.city}, {data.institute.country} · {data.institute.plan.toUpperCase()} plan
          </p>
        </div>
        <div className="rounded-2xl bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-slate-200">
          Subscription: <strong>{data.metrics.daysRemaining}</strong> days remaining
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <p className="text-sm text-slate-500">{c.label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">Paper quota usage</span>
          <span>
            {data.metrics.quotaUsed} / {data.metrics.quotaMax}
          </span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-600"
            style={{ width: `${data.metrics.quotaPercent}%` }}
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/builder" className="rounded-2xl bg-indigo-700 p-5 text-white shadow-sm">
          <FileStack className="mb-3" />
          <h2 className="text-lg font-semibold">Create Exam Paper (PK & GCC)</h2>
          <p className="mt-1 text-sm text-indigo-100">Dual-medium A4 builder with KaTeX preview.</p>
        </Link>
        <Link href="/mock" className="rounded-2xl bg-emerald-700 p-5 text-white shadow-sm">
          <Timer className="mb-3" />
          <h2 className="text-lg font-semibold">Launch Online Mock Exam</h2>
          <p className="mt-1 text-sm text-emerald-100">Timed runner with instant auto-grading.</p>
        </Link>
        <Link href="/questions" className="rounded-2xl bg-slate-900 p-5 text-white shadow-sm">
          <BookOpen className="mb-3" />
          <h2 className="text-lg font-semibold">Browse Question Bank</h2>
          <p className="mt-1 text-sm text-slate-300">Search Pakistan and GCC items in EN / UR / AR.</p>
        </Link>
      </div>
    </div>
  );
}
