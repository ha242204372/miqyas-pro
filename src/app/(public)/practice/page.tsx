"use client";

import { useEffect, useState } from "react";
import { BidiMath, optionLabels } from "@/components/BidiMath";
import { GlassCard3D } from "@/components/GlassCard3D";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";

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
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [readyTitle, setReadyTitle] = useState("");

  async function start() {
    const ready = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("ready") : null;
    if (ready) {
      const [board, classSlug, subject, paper] = ready.split("/");
      const res = await fetch(`/api/public/ready-papers/paper?board=${board}&class=${classSlug}&subject=${subject}&paper=${paper}`);
      const data = await res.json();
      const mcqs = ((data.paper?.questions ?? []) as Q[]).filter((question) => question.optionsEn?.length);
      setReadyTitle(data.summary?.title ?? "Ready paper mock");
      setQuestions(mcqs);
      setSecondsLeft((data.summary?.durationMinutes ?? 30) * 60);
      setAnswers({});
      setDone(false);
      return;
    }
    const res = await fetch(`/api/public/practice?track=${track}`);
    const data = await res.json();
    setQuestions(data.questions ?? []);
    setAnswers({});
    setDone(false);
    setSecondsLeft(null);
  }

  const score = questions.filter((q) => answers[q.id] === q.correctOptionIndex).length;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("ready")) start();
    // Start the ready-paper mock once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (secondsLeft === null || done) return;
    if (secondsLeft <= 0) {
      setDone(true);
      return;
    }
    const timer = window.setTimeout(() => setSecondsLeft((value) => (value === null ? value : value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft, done]);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">No login required</p>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">30 MCQs</span>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Free practice</span>
        </div>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">{readyTitle || "30-MCQ free practice portal"}</h1>
        {secondsLeft !== null && !done ? <p className="th-pop-pill mt-2 px-2.5 py-0.5 text-xs">Time left {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</p> : null}
        {readyTitle ? (
          <div className="mt-3">
            <WhatsAppShareButton
              share={{
                title: readyTitle,
                marks: questions.length,
                url: typeof window !== "undefined" ? window.location.href : "/practice",
                mockUrl: typeof window !== "undefined" ? window.location.href : "/practice",
              }}
            />
          </div>
        ) : (
          <div className="mt-3">
            <WhatsAppShareButton
              share={{
                title: "Miqyas Pro free practice",
                url: typeof window !== "undefined" ? `${window.location.origin}/practice` : "/practice",
              }}
            />
          </div>
        )}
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
          <p className="text-2xl font-bold text-[var(--th-text)]">
            Score {score}/{questions.length}
          </p>
        </GlassCard3D>
      ) : null}
      <div className="space-y-3">
        {questions.map((q, i) => (
          <GlassCard3D key={q.id} className="p-4" tilt={false}>
            <p className="text-sm text-[var(--th-text-2)]">Q{i + 1}</p>
            <p className="text-[var(--th-text)]">
              <BidiMath text={q.stemEn} />
            </p>
            {q.stemUr ? (
              <p className="font-urdu mt-1 text-[var(--th-text)]" dir="rtl">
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
                    answers[q.id] === idx ? "border-[var(--th-highlight)] bg-[var(--th-highlight-soft)]" : "border-[color-mix(in_srgb,var(--th-highlight)_36%,var(--th-border))]"
                  }`}
                >
                  {optionLabels("en")[idx]}) <BidiMath text={opt} />
                </button>
              ))}
            </div>
            {done ? (
              <p className="mt-2 text-sm text-[var(--th-accent-2)]">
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
