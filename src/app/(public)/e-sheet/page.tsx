"use client";

import { useMemo, useState } from "react";
import { ScaledPreview } from "@/components/ScaledPreview";

export default function ESheetPage() {
  const [klass, setKlass] = useState("9th");
  const [subject, setSubject] = useState("Physics");
  const [school, setSchool] = useState("Miqyas Demo Academy");
  const [shift, setShift] = useState("Morning");
  const [mcqCount, setMcqCount] = useState(12);
  const [optionMode, setOptionMode] = useState<"A-D" | "A-E">("A-D");
  const [shortCount, setShortCount] = useState(6);
  const [longCount, setLongCount] = useState(3);

  const options = optionMode === "A-E" ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
  const questions = useMemo(() => {
    const items: { n: number; kind: string }[] = [];
    for (let i = 1; i <= mcqCount; i += 1) items.push({ n: i, kind: "MCQ" });
    for (let i = 1; i <= shortCount; i += 1) items.push({ n: mcqCount + i, kind: "Short" });
    for (let i = 1; i <= longCount; i += 1) items.push({ n: mcqCount + shortCount + i, kind: "Long" });
    return items;
  }, [mcqCount, shortCount, longCount]);

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Free tool</p>
        <h1 className="text-2xl font-bold text-white">E-Sheet 2027 practice answer booklet</h1>
        <div className="glass-panel mt-4 grid gap-3 p-4 md:grid-cols-3">
          <select className="rounded-xl px-3 py-2" value={klass} onChange={(e) => setKlass(e.target.value)}>
            {["9th", "10th", "1st Year", "2nd Year", "IGCSE"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input className="rounded-xl px-3 py-2" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <input className="rounded-xl px-3 py-2" value={school} onChange={(e) => setSchool(e.target.value)} />
          <select className="rounded-xl px-3 py-2" value={shift} onChange={(e) => setShift(e.target.value)}>
            <option>Morning</option>
            <option>Evening</option>
          </select>
          <input type="number" className="rounded-xl px-3 py-2" value={mcqCount} onChange={(e) => setMcqCount(Number(e.target.value))} />
          <select className="rounded-xl px-3 py-2" value={optionMode} onChange={(e) => setOptionMode(e.target.value as "A-D" | "A-E")}>
            <option value="A-D">MCQ A–D</option>
            <option value="A-E">MCQ A–E</option>
          </select>
          <input type="number" className="rounded-xl px-3 py-2" value={shortCount} onChange={(e) => setShortCount(Number(e.target.value))} />
          <input type="number" className="rounded-xl px-3 py-2" value={longCount} onChange={(e) => setLongCount(Number(e.target.value))} />
          <button type="button" onClick={() => window.print()} className="btn-primary px-4 py-2 text-sm">
            Print booklet
          </button>
        </div>
      </div>

      <ScaledPreview>
      <section className="a4-sheet mx-auto bg-white p-8 text-slate-900">
        <p className="text-center text-xs uppercase tracking-[0.2em] text-indigo-700">Punjab On-Screen Marking 2027</p>
        <h2 className="mt-2 text-center text-2xl font-bold">{school}</h2>
        <p className="text-center">
          {klass} · {subject} · {shift} shift
        </p>
        <p className="mt-2 text-center text-sm">Paper Code: ________ &nbsp; Roll No: ________</p>
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold">Roll number bubbles</p>
          <div className="grid grid-cols-6 gap-2">
            {Array.from({ length: 6 }).map((_, col) => (
              <div key={col} className="space-y-1">
                {Array.from({ length: 10 }).map((__, n) => (
                  <div key={n} className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 text-[10px]">
                    {n}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-6 space-y-1 text-sm">
          <p>Instructions / ہدایات / تعليمات: Fill bubbles completely. Write in the allotted space only.</p>
          <p className="font-urdu" dir="rtl">
            ہدایات: بلبلے مکمل بھریں اور مقررہ جگہ پر ہی لکھیں۔
          </p>
          <p className="font-arabic" dir="rtl">
            تعليمات: ظلّل الدوائر بالكامل واكتب في المساحة المحددة فقط.
          </p>
        </div>
      </section>
      </ScaledPreview>

      {questions.map((q) => (
        <ScaledPreview key={q.n}>
        <section className="a4-sheet print-break mx-auto mt-6 bg-white p-8 text-slate-900">
          <div className="flex justify-between text-sm">
            <span>
              Q{q.n} · {q.kind}
            </span>
            <span>{subject}</span>
          </div>
          {q.kind === "MCQ" ? (
            <div className="mt-6 flex gap-3">
              {options.map((opt) => (
                <span key={opt} className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-800">
                  {opt}
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {Array.from({ length: q.kind === "Long" ? 10 : 5 }).map((_, i) => (
                <div key={i} className="h-6 border-b border-slate-400" />
              ))}
            </div>
          )}
        </section>
        </ScaledPreview>
      ))}
    </div>
  );
}
