"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { POSITIONING } from "@/lib/marketing-pricing";

const SAMPLE = [
  {
    stem: "The SI unit of electric current is:",
    options: ["Ampere", "Volt", "Ohm", "Watt"],
    answer: 0,
    slo: "Identify SI units of physical quantities",
  },
  {
    stem: "Speed is defined as:",
    options: ["distance × time", "distance / time", "time / distance", "acceleration × time"],
    answer: 1,
    slo: "Describe distance, displacement and speed",
  },
  {
    stem: "The SI unit of momentum is:",
    options: ["kg m s⁻¹", "Newton", "Joule", "Watt"],
    answer: 0,
    slo: "Define momentum and its SI unit",
  },
];

const SETS = ["A", "B", "C", "D"] as const;

export default function PublicDemoPage() {
  const [step, setStep] = useState(1);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const score = useMemo(
    () => SAMPLE.filter((item, index) => answers[index] === item.answer).length,
    [answers],
  );
  const weak = SAMPLE.filter((item, index) => answers[index] !== item.answer).map((item) => item.slo);

  return (
    <div className="app-canvas min-h-screen">
      <header className="app-header sticky top-0 z-30 px-4 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link href="/demo" className="font-bold text-[var(--th-text)]">Miqyas Pro public demo</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <Link href="/pakistan" className="btn-ghost px-3 py-1.5">Pakistan</Link>
            <Link href="/gcc" className="btn-ghost px-3 py-1.5">GCC</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <section className="glass-panel p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent-2)]">No login · sample content only</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--th-text)]">{POSITIONING}</h1>
          <p className="mt-3 text-sm text-[var(--th-text-2)]">
            This demo uses sample questions only. It does not open the admin console, student records, or a live mock.
            Answer keys for the timed sample stay hidden until you submit.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {["1 Paper", "2 Sets A–D", "3 Timed mock", "4 Parent scorecard"].map((label, index) => (
              <button
                key={label}
                type="button"
                className={step === index + 1 ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"}
                onClick={() => setStep(index + 1)}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {step === 1 ? (
          <section className="glass-panel space-y-3 p-6">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">Paper generation</h2>
            <p className="text-sm text-[var(--th-text-2)]">
              A teacher picks a board, class, and chapters. Miqyas Pro assembles a print-ready paper from the same bank used for the online mock.
            </p>
            <div className="rounded-2xl border border-[var(--th-border)] bg-white p-4 text-black">
              <p className="text-center text-sm font-bold">MIQYAS DEMO ACADEMY</p>
              <p className="text-center text-xs">Class 9 (Physics) · Sample paper · 45 Min</p>
              <p className="mt-3 text-sm font-semibold">Question No. 1 · Choose the correct answer.</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {SAMPLE.map((item) => <li key={item.stem}>{item.stem}</li>)}
              </ol>
            </div>
            <a className="btn-ghost inline-flex px-3 py-2 text-sm" href="/api/public/samples/paper?region=pk&set=A">Download sample paper PDF</a>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="glass-panel space-y-3 p-6">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">Set A–D with answer keys</h2>
            <p className="text-sm text-[var(--th-text-2)]">Each set keeps the same questions and changes the order. The answer key is a separate PDF.</p>
            <div className="grid gap-3 md:grid-cols-2">
              {SETS.map((set) => (
                <div key={set} className="rounded-2xl border border-[var(--th-border)] p-4">
                  <p className="font-semibold text-[var(--th-text)]">Set {set}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <a className="btn-ghost px-3 py-1.5 text-sm" href={`/api/public/samples/paper?region=pk&set=${set}`}>Paper PDF</a>
                    <a className="btn-ghost px-3 py-1.5 text-sm" href={`/api/public/samples/paper?region=pk&set=${set}&mode=key`}>Answer key PDF</a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="glass-panel space-y-4 p-6">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">Timed mock</h2>
            <p className="text-sm text-[var(--th-text-2)]">Sample timer: 5 minutes. Correct options are not shown before submit.</p>
            {SAMPLE.map((item, index) => (
              <fieldset key={item.stem} className="rounded-2xl border border-[var(--th-border)] p-4">
                <legend className="px-1 text-sm font-semibold text-[var(--th-text)]">{index + 1}. {item.stem}</legend>
                <div className="mt-2 grid gap-2">
                  {item.options.map((option, optionIndex) => (
                    <label key={option} className="flex items-center gap-2 text-sm text-[var(--th-text-2)]">
                      <input
                        type="radio"
                        name={`q-${index}`}
                        checked={answers[index] === optionIndex}
                        onChange={() => setAnswers((prev) => ({ ...prev, [index]: optionIndex }))}
                        disabled={submitted}
                      />
                      {option}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button
              type="button"
              className="btn-primary px-4 py-2 text-sm"
              onClick={() => {
                setSubmitted(true);
                setStep(4);
              }}
            >
              Submit sample mock
            </button>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="glass-panel space-y-3 p-6">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">Parent scorecard</h2>
            {submitted ? (
              <>
                <p className="text-sm text-[var(--th-text-2)]">Sample Student · Score {score}/{SAMPLE.length} ({Math.round((score / SAMPLE.length) * 100)}%)</p>
                <p className="text-sm text-[var(--th-text-2)]">Weak SLOs: {weak.join(", ") || "None"}</p>
                <p className="whitespace-pre-wrap rounded-2xl border border-[var(--th-border)] p-4 text-sm text-[var(--th-text-2)]">
                  {`Miqyas Pro scorecard\nSample Student\nScore: ${score}/${SAMPLE.length} (${Math.round((score / SAMPLE.length) * 100)}%)\nWeak SLOs: ${weak.join(", ") || "None"}`}
                </p>
              </>
            ) : (
              <p className="text-sm text-[var(--th-text-2)]">Submit the sample mock to see the parent scorecard. No live student record is used.</p>
            )}
          </section>
        ) : null}
      </main>
    </div>
  );
}
