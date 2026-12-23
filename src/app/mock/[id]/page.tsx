"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { BidiMath, dirFor, fontFor, optionLabels } from "@/components/BidiMath";
import type { QuestionDTO } from "@/lib/types";

type Exam = {
  id: string;
  title: string;
  language: "en" | "ar" | "ur";
  durationMinutes: number;
  totalMarks: number;
  accessCode: string;
};

type Result = {
  score: number;
  totalMarks: number;
  percentage: number;
  timeSpentSeconds: number;
  breakdown: Record<string, { correct: number; total: number; accuracy: number }>;
  review: {
    questionId: string;
    chapterName: string;
    stemEn: string;
    stemUr: string | null;
    stemAr: string | null;
    optionsEn: string[] | null;
    optionsUr: string[] | null;
    optionsAr: string[] | null;
    selectedOptionIndex: number | null;
    correctOptionIndex: number | null;
    isCorrect: boolean;
    explanationEn: string | null;
    explanationAr: string | null;
  }[];
  examTitle: string;
  language: "en" | "ar" | "ur";
};

export default function MockRunnerPage() {
  const params = useParams<{ id: string }>();
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [name, setName] = useState("Demo Student");
  const [email, setEmail] = useState("student@example.com");
  const [code, setCode] = useState("");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remaining, setRemaining] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/mock/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Exam not found");
        setExam(data.exam);
        setQuestions(data.questions ?? []);
        setCode(data.exam.accessCode);
        setRemaining(data.exam.durationMinutes * 60);
      })
      .catch((e) => setError(e.message));
  }, [params.id]);

  useEffect(() => {
    if (!attemptId || result) return;
    const t = setInterval(() => {
      setRemaining((s) => {
        if (s <= 1) {
          clearInterval(t);
          void submit(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, result]);

  const current = questions[index];
  const lang = exam?.language ?? "en";
  const dir = dirFor(lang);
  const labels = optionLabels(lang);

  const stem = useMemo(() => {
    if (!current) return "";
    if (lang === "ur") return current.stemUr || current.stemEn;
    if (lang === "ar") return current.stemAr || current.stemEn;
    return current.stemEn;
  }, [current, lang]);

  const options = useMemo(() => {
    if (!current) return [];
    if (lang === "ur") return current.optionsUr || current.optionsEn || [];
    if (lang === "ar") return current.optionsAr || current.optionsEn || [];
    return current.optionsEn || [];
  }, [current, lang]);

  async function start(e: FormEvent) {
    e.preventDefault();
    const res = await fetch(`/api/mock/${params.id}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentName: name, studentEmail: email, accessCode: code }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not start");
      return;
    }
    setAttemptId(data.attempt.id);
    setStartedAt(Date.now());
    setError("");
  }

  async function submit(force = false) {
    if (!attemptId) return;
    if (!force && !result && !confirm("Submit this mock exam now?")) return;
    const payload = {
      timeSpentSeconds: startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0,
      answers: questions.map((q) => ({
        questionId: q.id,
        selectedOptionIndex: answers[q.id] ?? null,
        flagged: Boolean(flagged[q.id]),
      })),
    };
    const res = await fetch(`/api/mock/attempts/${attemptId}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Submit failed");
      return;
    }
    setResult(data.result);
  }

  if (error && !exam) return <p className="p-8 text-rose-700">{error}</p>;
  if (!exam) return <p className="p-8">Loading exam…</p>;

  if (result) {
    return (
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-700">Auto-graded result</p>
          <h1 className="text-2xl font-bold">{result.examTitle}</h1>
          <p className="mt-2 text-4xl font-black text-indigo-800">
            {result.score}/{result.totalMarks} · {result.percentage}%
          </p>
          <p className="text-sm text-slate-500">Time spent: {result.timeSpentSeconds}s</p>
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="mb-3 font-semibold">Chapter / topic accuracy</h2>
          <div className="space-y-2">
            {Object.entries(result.breakdown).map(([chapter, row]) => (
              <div key={chapter}>
                <div className="flex justify-between text-sm">
                  <span>{chapter}</span>
                  <span>
                    {row.correct}/{row.total} · {row.accuracy}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${row.accuracy}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          {result.review.map((item, i) => {
            const reviewLang = result.language;
            const reviewDir = dirFor(reviewLang);
            const reviewStem =
              reviewLang === "ur" ? item.stemUr || item.stemEn : reviewLang === "ar" ? item.stemAr || item.stemEn : item.stemEn;
            return (
              <article key={item.questionId} className={`rounded-2xl bg-white p-4 ring-1 ${item.isCorrect ? "ring-emerald-200" : "ring-rose-200"}`}>
                <p className="text-xs text-slate-500">
                  Q{i + 1} · {item.chapterName} · {item.isCorrect ? "Correct" : "Incorrect"}
                </p>
                <p className={fontFor(reviewLang)} dir={reviewDir}>
                  <BidiMath text={reviewStem} dir={reviewDir} />
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  Your answer: {item.selectedOptionIndex === null ? "—" : optionLabels(reviewLang)[item.selectedOptionIndex]} ·
                  Correct: {item.correctOptionIndex === null ? "—" : optionLabels(reviewLang)[item.correctOptionIndex]}
                </p>
                {item.explanationEn || item.explanationAr ? (
                  <p className="mt-1 text-sm text-slate-500">
                    <BidiMath text={reviewLang === "ar" ? item.explanationAr || item.explanationEn : item.explanationEn} dir={reviewDir} />
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  if (!attemptId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <form onSubmit={start} className="w-full max-w-md space-y-3 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h1 className="text-xl font-bold">{exam.title}</h1>
          <p className="text-sm text-slate-500">
            {exam.durationMinutes} minutes · {questions.length} questions · {exam.totalMarks} marks
          </p>
          <input className="w-full rounded-xl border px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} placeholder="Student name" />
          <input className="w-full rounded-xl border px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
          <input className="w-full rounded-xl border px-3 py-2" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Access code" />
          {error ? <p className="text-sm text-rose-600">{error}</p> : null}
          <button className="w-full rounded-xl bg-indigo-700 py-2.5 font-semibold text-white">Begin timed exam</button>
        </form>
      </div>
    );
  }

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-white px-4 py-3">
        <div>
          <p className="text-sm font-semibold">{exam.title}</p>
          <p className="text-xs text-slate-500">
            Question {index + 1} of {questions.length}
          </p>
        </div>
        <div className="rounded-xl bg-slate-900 px-3 py-2 font-mono text-white">
          {mm}:{ss}
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-5 lg:grid-cols-[1fr_220px]">
        <section className={`rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 ${fontFor(lang)}`} dir={dir}>
          {current ? (
            <>
              <p className="text-lg leading-8">
                <BidiMath text={stem} dir={dir} />
              </p>
              <div className="mt-4 space-y-2">
                {options.map((opt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: i }))}
                    className={`flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left ${
                      answers[current.id] === i ? "border-indigo-600 bg-indigo-50" : "border-slate-200"
                    }`}
                  >
                    <span className="font-semibold">{labels[i]}</span>
                    <BidiMath text={opt} dir={dir} />
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className="rounded-xl border px-3 py-2 text-sm">
                  Previous
                </button>
                <button
                  type="button"
                  disabled={index === questions.length - 1}
                  onClick={() => setIndex((i) => i + 1)}
                  className="rounded-xl border px-3 py-2 text-sm"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => setFlagged((prev) => ({ ...prev, [current.id]: !prev[current.id] }))}
                  className="rounded-xl border px-3 py-2 text-sm"
                >
                  {flagged[current.id] ? "Unflag" : "Flag"}
                </button>
                <button type="button" onClick={() => submit()} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">
                  Submit exam
                </button>
              </div>
            </>
          ) : null}
        </section>
        <aside className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <p className="mb-3 text-sm font-semibold">Palette</p>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, i) => {
              const answered = answers[q.id] !== undefined && answers[q.id] !== null;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`h-9 rounded-lg text-xs font-semibold ${
                    flagged[q.id]
                      ? "bg-amber-200"
                      : answered
                        ? "bg-emerald-600 text-white"
                        : i === index
                          ? "bg-indigo-700 text-white"
                          : "bg-slate-100"
                  }`}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
