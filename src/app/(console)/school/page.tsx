"use client";

import { useEffect, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";

type SchoolData = {
  teachers: { id: string; fullName: string; email: string; role: string }[];
  students: { id: string; name: string; email: string; rollNumber: string; latestScore: string | null; whatsappUrl: string }[];
  sections: { id: string; name: string }[];
  assignments: { id: string; title: string; examTitle: string | null; accessCode: string | null; dueAt: string | null }[];
  exams: { id: string; title: string; accessCode: string }[];
  analytics: { code: string; title: string; accuracy: number }[];
};

export default function SchoolPage() {
  const [data, setData] = useState<SchoolData | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ fullName: "", email: "", password: "", role: "student", rollNumber: "", sectionId: "" });
  const [assign, setAssign] = useState({ title: "", mockExamId: "", sectionId: "", dueAt: "" });

  async function load() {
    const res = await fetch("/api/school");
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Unable to load school portal");
    setData(json);
    if (json.sections?.[0] && !form.sectionId) {
      setForm((prev) => ({ ...prev, sectionId: json.sections[0].id }));
      setAssign((prev) => ({ ...prev, sectionId: json.sections[0].id, mockExamId: json.exams?.[0]?.id ?? "" }));
    }
  }

  useEffect(() => {
    load().catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createUser() {
    const res = await fetch("/api/school", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create-user", ...form }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error ?? "Unable to create account");
    setForm((prev) => ({ ...prev, fullName: "", email: "", password: "" }));
    await load();
  }

  async function assignTest() {
    const res = await fetch("/api/school", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "assign-test", ...assign }),
    });
    const json = await res.json();
    if (!res.ok) return setError(json.error ?? "Unable to assign test");
    await load();
  }

  if (error && !data) return <p className="text-[var(--th-danger)]">{error}</p>;
  if (!data) return <p className="text-[var(--th-text-2)]">Loading school portal…</p>;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">School console</p>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Teachers, students and class analytics</h1>
      </div>
      {error ? <p className="text-[var(--th-danger)]">{error}</p> : null}

      <div className="grid gap-4 xl:grid-cols-2">
        <GlassCard3D className="p-5" tilt={false}>
          <h2 className="font-semibold text-[var(--th-text)]">Teachers</h2>
          <ul className="mt-2 space-y-1 text-sm text-[var(--th-text-2)]">
            {data.teachers.map((t) => (
              <li key={t.id}>
                {t.fullName} · {t.email} · {t.role}
              </li>
            ))}
          </ul>
        </GlassCard3D>
        <GlassCard3D className="p-5" tilt={false}>
          <h2 className="font-semibold text-[var(--th-text)]">Students by class / section</h2>
          <ul className="mt-2 space-y-2 text-sm text-[var(--th-text-2)]">
            {data.students.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {s.rollNumber} · {s.name} · {s.latestScore ?? "No attempt"}
                </span>
                <a className="btn-emerald px-2 py-1 text-xs" href={s.whatsappUrl} target="_blank" rel="noreferrer">
                  WhatsApp scorecard
                </a>
              </li>
            ))}
          </ul>
        </GlassCard3D>
      </div>

      <GlassCard3D className="p-5" tilt={false}>
        <div className="grid gap-2 md:grid-cols-3">
          <input className="rounded-xl px-3 py-2" placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <input className="rounded-xl px-3 py-2" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="rounded-xl px-3 py-2" type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="rounded-xl px-3 py-2" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="teacher">Teacher</option>
            <option value="student">Student</option>
          </select>
          <select className="rounded-xl px-3 py-2" value={form.sectionId} onChange={(e) => setForm({ ...form, sectionId: e.target.value })}>
            {data.sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input className="rounded-xl px-3 py-2" placeholder="Roll number" value={form.rollNumber} onChange={(e) => setForm({ ...form, rollNumber: e.target.value })} />
          <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={createUser}>
            Create hashed account
          </button>
        </div>
      </GlassCard3D>

      <GlassCard3D className="p-5" tilt={false}>
        <h2 className="font-semibold text-[var(--th-text)]">Test assignments</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-4">
          <input className="rounded-xl px-3 py-2" placeholder="Assignment title" value={assign.title} onChange={(e) => setAssign({ ...assign, title: e.target.value })} />
          <select className="rounded-xl px-3 py-2" value={assign.mockExamId} onChange={(e) => setAssign({ ...assign, mockExamId: e.target.value })}>
            {data.exams.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
          <input type="date" className="rounded-xl px-3 py-2" value={assign.dueAt} onChange={(e) => setAssign({ ...assign, dueAt: e.target.value })} />
          <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={assignTest}>
            Assign to class
          </button>
        </div>
        <ul className="mt-3 space-y-1 text-sm text-[var(--th-text-2)]">
          {data.assignments.map((a) => (
            <li key={a.id}>
              {a.title} · {a.examTitle} · {a.accessCode} · due {a.dueAt ? a.dueAt.slice(0, 10) : "—"}
            </li>
          ))}
        </ul>
      </GlassCard3D>

      <GlassCard3D className="p-5" tilt={false}>
        <h2 className="font-semibold text-[var(--th-text)]">Class-wide weak SLO analytics</h2>
        <div className="mt-3 space-y-2">
          {data.analytics.map((row) => (
            <div key={row.code}>
              <div className="flex justify-between text-sm text-[var(--th-text)]">
                <span>
                  {row.code} · {row.title}
                </span>
                <span>{row.accuracy}%</span>
              </div>
              <div className="quota-track mt-1 h-2.5 overflow-hidden rounded-full">
                <div className="quota-fill h-full rounded-full" style={{ width: `${row.accuracy}%` }} />
              </div>
            </div>
          ))}
          {!data.analytics.length ? <p className="text-sm text-[var(--th-text-2)]">No submitted class attempts yet.</p> : null}
        </div>
      </GlassCard3D>
    </div>
  );
}
