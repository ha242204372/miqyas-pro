"use client";

import { useEffect, useMemo, useState } from "react";
import { Bubble, DigitBoxes, OmGrid } from "@/components/OsmPage";
import { ScaledPreview } from "@/components/ScaledPreview";

type Tab = "omr" | "datesheet" | "results" | "gpa" | "lessons";
type Plan = { id: string; title: string; objectives: string; activities: string; assessment: string; homework: string };

const TABS: { id: Tab; label: string }[] = [
  { id: "omr", label: "OMR Sheet" },
  { id: "datesheet", label: "Date Sheet" },
  { id: "results", label: "Result Card" },
  { id: "gpa", label: "GPA Calculator" },
  { id: "lessons", label: "Lesson Plans" },
];

function gradeFor(scale: string, pct: number) {
  if (scale === "igcse") {
    if (pct >= 90) return "A*";
    if (pct >= 80) return "A";
    if (pct >= 70) return "B";
    if (pct >= 60) return "C";
    if (pct >= 50) return "D";
    return "U";
  }
  if (pct >= 80) return "A+";
  if (pct >= 70) return "A";
  if (pct >= 60) return "B";
  if (pct >= 50) return "C";
  if (pct >= 40) return "D";
  if (pct >= 33) return "E";
  return "F";
}

export default function ToolsPage() {
  const [tab, setTab] = useState<Tab>("omr");
  const [school, setSchool] = useState("Miqyas Demo Academy");
  const [mcqCount, setMcqCount] = useState(50);
  const [optionMode, setOptionMode] = useState<"A-D" | "A-E">("A-D");
  const [rows, setRows] = useState([
    { subject: "Physics", date: "2027-03-10", shift: "Morning", room: "Hall A" },
    { subject: "Mathematics", date: "2027-03-12", shift: "Morning", room: "Hall B" },
  ]);
  const [scale, setScale] = useState("ptb");
  const [marks, setMarks] = useState([
    { subject: "Physics", obtained: 68, total: 75 },
    { subject: "Mathematics", obtained: 71, total: 75 },
    { subject: "English", obtained: 62, total: 75 },
  ]);
  const [gpaRows, setGpaRows] = useState([
    { subject: "Physics", marks: 82, credit: 3 },
    { subject: "Math", marks: 76, credit: 3 },
  ]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planForm, setPlanForm] = useState({ title: "", objectives: "", activities: "", assessment: "", homework: "" });
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    fetch("/api/public/branding")
      .then((r) => r.json())
      .then((d) => {
        if (d.branding?.nameEn) setSchool(d.branding.nameEn);
      });
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d) => {
        if (d.user) {
          setSignedIn(true);
          return fetch("/api/lesson-plans").then((r) => r.json());
        }
        return null;
      })
      .then((d) => {
        if (d?.plans) setPlans(d.plans);
      })
      .catch(() => undefined);
  }, []);

  const options = optionMode === "A-E" ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
  const totals = useMemo(() => {
    const obtained = marks.reduce((s, r) => s + Number(r.obtained), 0);
    const total = marks.reduce((s, r) => s + Number(r.total), 0);
    const pct = total ? Number(((obtained / total) * 100).toFixed(1)) : 0;
    return { obtained, total, pct, grade: gradeFor(scale, pct) };
  }, [marks, scale]);

  const gpa = useMemo(() => {
    const points = gpaRows.map((r) => {
      const pct = Number(r.marks);
      const gp = pct >= 85 ? 4 : pct >= 80 ? 3.7 : pct >= 75 ? 3.3 : pct >= 70 ? 3 : pct >= 65 ? 2.7 : pct >= 60 ? 2.3 : pct >= 55 ? 2 : pct >= 50 ? 1 : 0;
      return { ...r, gp };
    });
    const credits = points.reduce((s, r) => s + Number(r.credit), 0);
    const cgpa = credits ? points.reduce((s, r) => s + r.gp * Number(r.credit), 0) / credits : 0;
    const avg = points.length ? points.reduce((s, r) => s + Number(r.marks), 0) / points.length : 0;
    return { points, cgpa: Number(cgpa.toFixed(2)), avg: Number(avg.toFixed(1)) };
  }, [gpaRows]);

  async function savePlan() {
    if (!planForm.title) return;
    if (signedIn) {
      const res = await fetch("/api/lesson-plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(planForm),
      });
      const data = await res.json();
      if (data.plan) setPlans((prev) => [data.plan, ...prev]);
    } else {
      setPlans((prev) => [{ id: crypto.randomUUID(), ...planForm }, ...prev]);
    }
    setPlanForm({ title: "", objectives: "", activities: "", assessment: "", homework: "" });
  }

  async function removePlan(id: string) {
    if (signedIn) await fetch(`/api/lesson-plans/${id}`, { method: "DELETE" });
    setPlans((prev) => prev.filter((p) => p.id !== id));
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Free teacher tools</p>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Teacher Tools Suite</h1>
        <p className="mt-2 text-sm">
          Academic Suite:{" "}
          <a className="underline" href="/syllabus-planner">
            Syllabus Planner
          </a>
          {" · "}
          <a className="underline" href="/date-sheet">
            Date Sheet
          </a>
          {" · "}
          <a className="underline" href="/revision-planner">
            Revision Planner
          </a>
          {" · "}
          <a className="underline" href="/certificates">
            Certificates
          </a>
          {" · "}
          <a className="underline" href="/resources">
            Resources Hub
          </a>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={tab === t.id ? "btn-primary px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm"}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "omr" ? (
        <>
          <div className="no-print glass-panel grid gap-3 p-4 md:grid-cols-4">
            <input className="rounded-xl px-3 py-2" value={school} onChange={(e) => setSchool(e.target.value)} />
            <select className="rounded-xl px-3 py-2" value={mcqCount} onChange={(e) => setMcqCount(Number(e.target.value))}>
              <option value={30}>30 MCQs</option>
              <option value={50}>50 MCQs</option>
              <option value={100}>100 MCQs</option>
            </select>
            <select className="rounded-xl px-3 py-2" value={optionMode} onChange={(e) => setOptionMode(e.target.value as "A-D" | "A-E")}>
              <option value="A-D">A–D</option>
              <option value="A-E">A–E</option>
            </select>
            <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={() => window.print()}>
              Print OMR sheet
            </button>
          </div>
          <ScaledPreview>
            <section className="a4-sheet osm-page relative bg-white p-8 text-black">
              <h2 className="text-center text-xl font-black">{school}</h2>
              <p className="text-center text-sm font-bold">OMR / BUBBLE ANSWER SHEET</p>
              <div className="mt-3 grid grid-cols-[1fr_40mm] gap-4">
                <div>
                  <p className="text-xs font-bold">Roll No.</p>
                  <DigitBoxes count={8} />
                  <OmGrid cols={8} />
                </div>
                <div className="border-2 border-black p-2 text-xs">
                  <p>Name: _______________</p>
                  <p className="mt-2">Class: ______________</p>
                  <p className="mt-2">Subject: ____________</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
                {Array.from({ length: mcqCount }).map((_, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <span className="w-6 font-bold">{i + 1}.</span>
                    {options.map((opt) => (
                      <Bubble key={opt} label={opt} />
                    ))}
                  </div>
                ))}
              </div>
            </section>
          </ScaledPreview>
        </>
      ) : null}

      {tab === "datesheet" ? (
        <>
          <div className="no-print glass-panel space-y-2 p-4">
            {rows.map((row, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-4">
                <input className="rounded-xl px-3 py-2" value={row.subject} onChange={(e) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, subject: e.target.value } : r)))} />
                <input type="date" className="rounded-xl px-3 py-2" value={row.date} onChange={(e) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, date: e.target.value } : r)))} />
                <input className="rounded-xl px-3 py-2" value={row.shift} onChange={(e) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, shift: e.target.value } : r)))} />
                <input className="rounded-xl px-3 py-2" value={row.room} onChange={(e) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, room: e.target.value } : r)))} />
              </div>
            ))}
            <div className="flex gap-2">
              <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setRows((prev) => [...prev, { subject: "", date: "", shift: "Morning", room: "" }])}>
                Add subject
              </button>
              <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>
                Print date sheet
              </button>
            </div>
          </div>
          <ScaledPreview>
            <section className="a4-sheet bg-white p-8 text-black">
              <h2 className="text-center text-xl font-black">{school}</h2>
              <p className="text-center font-bold">EXAMINATION DATE SHEET 2027</p>
              <table className="mt-4 w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {["Subject", "Date", "Shift", "Room"].map((h) => (
                      <th key={h} className="border-2 border-black p-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i}>
                      <td className="border-2 border-black p-2">{row.subject}</td>
                      <td className="border-2 border-black p-2">{row.date}</td>
                      <td className="border-2 border-black p-2">{row.shift}</td>
                      <td className="border-2 border-black p-2">{row.room}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </ScaledPreview>
        </>
      ) : null}

      {tab === "results" ? (
        <>
          <div className="no-print glass-panel space-y-2 p-4">
            <select className="rounded-xl px-3 py-2" value={scale} onChange={(e) => setScale(e.target.value)}>
              <option value="ptb">PTB / BISE</option>
              <option value="fbise">FBISE</option>
              <option value="igcse">IGCSE</option>
            </select>
            {marks.map((row, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-3">
                <input className="rounded-xl px-3 py-2" value={row.subject} onChange={(e) => setMarks((prev) => prev.map((r, idx) => (idx === i ? { ...r, subject: e.target.value } : r)))} />
                <input type="number" min={0} max={row.total} className="rounded-xl px-3 py-2" value={row.obtained} onChange={(e) => setMarks((prev) => prev.map((r, idx) => {
                  if (idx !== i) return r;
                  const total = Math.max(0, Number(r.total) || 0);
                  const raw = Number(e.target.value);
                  const obtained = Number.isFinite(raw) ? Math.min(total, Math.max(0, raw)) : 0;
                  return { ...r, obtained, total };
                }))} />
                <input type="number" min={0} className="rounded-xl px-3 py-2" value={row.total} onChange={(e) => setMarks((prev) => prev.map((r, idx) => {
                  if (idx !== i) return r;
                  const raw = Number(e.target.value);
                  const total = Number.isFinite(raw) ? Math.max(0, raw) : 0;
                  return { ...r, total, obtained: Math.min(Math.max(0, Number(r.obtained) || 0), total) };
                }))} />
              </div>
            ))}
            <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>
              Print result card
            </button>
          </div>
          <ScaledPreview>
            <section className="a4-sheet bg-white p-8 text-black">
              <h2 className="text-center text-xl font-black">{school}</h2>
              <p className="text-center font-bold">SCHOOL RESULT CARD</p>
              <table className="mt-4 w-full border-collapse text-sm">
                <thead>
                  <tr>
                    {["Subject", "Obtained", "Total", "Grade"].map((h) => (
                      <th key={h} className="border-2 border-black p-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {marks.map((row) => (
                    <tr key={row.subject}>
                      <td className="border-2 border-black p-2">{row.subject}</td>
                      <td className="border-2 border-black p-2">{row.obtained}</td>
                      <td className="border-2 border-black p-2">{row.total}</td>
                      <td className="border-2 border-black p-2">{gradeFor(scale, row.total ? (row.obtained / row.total) * 100 : 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-4 font-bold">
                Total {totals.obtained}/{totals.total} · {totals.pct}% · Grade {totals.grade}
              </p>
            </section>
          </ScaledPreview>
        </>
      ) : null}

      {tab === "gpa" ? (
        <div className="glass-panel space-y-3 p-4">
          {gpaRows.map((row, i) => (
            <div key={i} className="grid gap-2 md:grid-cols-3">
              <input className="rounded-xl px-3 py-2" value={row.subject} onChange={(e) => setGpaRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, subject: e.target.value } : r)))} />
              <input type="number" className="rounded-xl px-3 py-2" value={row.marks} onChange={(e) => setGpaRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, marks: Number(e.target.value) } : r)))} />
              <input type="number" className="rounded-xl px-3 py-2" value={row.credit} onChange={(e) => setGpaRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, credit: Number(e.target.value) } : r)))} />
            </div>
          ))}
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => setGpaRows((prev) => [...prev, { subject: "", marks: 0, credit: 3 }])}>
            Add subject
          </button>
          <p className="text-lg font-bold text-[var(--th-text)]">
            Percentage {gpa.avg}% · GPA/CGPA {gpa.cgpa} / 4.0
          </p>
        </div>
      ) : null}

      {tab === "lessons" ? (
        <div className="space-y-3">
          <div className="glass-panel grid gap-2 p-4">
            <input className="rounded-xl px-3 py-2" placeholder="Lesson title" value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} />
            <textarea className="rounded-xl px-3 py-2" placeholder="Objectives" value={planForm.objectives} onChange={(e) => setPlanForm({ ...planForm, objectives: e.target.value })} />
            <textarea className="rounded-xl px-3 py-2" placeholder="Activities" value={planForm.activities} onChange={(e) => setPlanForm({ ...planForm, activities: e.target.value })} />
            <textarea className="rounded-xl px-3 py-2" placeholder="Assessment" value={planForm.assessment} onChange={(e) => setPlanForm({ ...planForm, assessment: e.target.value })} />
            <textarea className="rounded-xl px-3 py-2" placeholder="Homework" value={planForm.homework} onChange={(e) => setPlanForm({ ...planForm, homework: e.target.value })} />
            <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={savePlan}>
              Save lesson plan
            </button>
            <p className="text-xs text-[var(--th-text-2)]">{signedIn ? "Saved to PostgreSQL with no plan cap." : "Sign in to persist plans. Local drafts stay unlimited."}</p>
          </div>
          {plans.map((plan) => (
            <div key={plan.id} className="glass-panel p-4">
              <div className="flex justify-between gap-2">
                <h2 className="font-semibold text-[var(--th-text)]">{plan.title}</h2>
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => removePlan(plan.id)}>
                  Delete
                </button>
              </div>
              <p className="mt-1 text-sm text-[var(--th-text-2)]">{plan.objectives}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
