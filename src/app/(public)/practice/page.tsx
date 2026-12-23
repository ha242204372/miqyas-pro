"use client";

import { useState } from "react";
import { BidiMath, optionLabels } from "@/components/BidiMath";
import { GlassCard3D } from "@/components/GlassCard3D";

type Q = {
  id: string;
  stemEn: string;
  stemUr: string | null;
  optionsEn: string[] | null;
  correctOptionIndex: number | null;
  explanationEn: string | null;
};

export default function PracticePage() {
  const [track, setTrack] = useState("pk");
  const [questions, setQuestions] = useState<Q[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [done, setDone] = useState(false);

  async function start() {
    const res = await fetch(`/api/public/practice?track=${track}`);
    const data = await res.json();
    setQuestions(data.questions ?? []);
    setAnswers({});
    setDone(false);
  }

  const score = questions.filter((q) => answers[q.id] === q.correctOptionIndex).length;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">No login required</p>
        <h1 className="text-2xl font-bold text-white">30-MCQ free practice portal</h1>
      </div>
      <div className="glass-panel flex flex-wrap gap-2 p-4">
        {[
          ["pk", "PK Boards"],
          ["gcc", "GCC / Qudurat / IGCSE"],
          ["job", "PPSC / FPSC / NTS"],
        ].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTrack(id)} className={track === id ? "btn-primary px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm"}>
            {label}
          </button>
        ))}
        <button type="button" onClick={start} className="btn-emerald px-4 py-2 text-sm">
          Start practice
        </button>
      </div>
      {done ? (
        <GlassCard3D className="p-5" tilt={false}>
          <p className="text-2xl font-bold text-white">
            Score {score}/{questions.length}
          </p>
        </GlassCard3D>
      ) : null}
      <div className="space-y-3">
        {questions.map((q, i) => (
          <GlassCard3D key={q.id} className="p-4" tilt={false}>
            <p className="text-sm text-slate-300">Q{i + 1}</p>
            <p className="text-white">
              <BidiMath text={q.stemEn} />
            </p>
            {q.stemUr ? (
              <p className="font-urdu mt-1 text-slate-100" dir="rtl">
                <BidiMath text={q.stemUr} dir="rtl" />
              </p>
            ) : null}
            <div className="mt-3 grid gap-2">
              {(q.optionsEn ?? []).map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                  className={`rounded-xl border px-3 py-2 text-left text-sm ${
                    answers[q.id] === idx ? "border-indigo-300 bg-indigo-400/20" : "border-white/15"
                  }`}
                >
                  {optionLabels("en")[idx]}) <BidiMath text={opt} />
                </button>
              ))}
            </div>
            {done ? (
              <p className="mt-2 text-sm text-emerald-200">
                {answers[q.id] === q.correctOptionIndex ? "Correct" : "Incorrect"} · {q.explanationEn || "Review the official key."}
              </p>
            ) : null}
          </GlassCard3D>
        ))}
      </div>
      {questions.length ? (
        <button type="button" onClick={() => setDone(true)} className="btn-primary px-4 py-2 text-sm">
          Submit and score
        </button>
      ) : null}
    </div>
  );
}
