"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { BidiMath, dirFor, fontFor, optionLabels } from "@/components/BidiMath";
import { englishCopy, englishOptionCopies, hasEnglishOptions } from "@/lib/english-copy";
import { isDualMedium } from "@/lib/mock-medium";
import { GlassCard3D } from "@/components/GlassCard3D";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import { mockSharePath, prefillAccessCode } from "@/lib/mock-entry";
import type { QuestionDTO } from "@/lib/types";

type Exam = {
  id: string;
  title: string;
  language: "en" | "ar" | "ur";
  medium?: string | null;
  durationMinutes: number;
  totalMarks: number;
  questionCount?: number;
};

type Result = {
  score: number;
  totalMarks: number;
  percentage: number;
  timeSpentSeconds: number;
  breakdown: Record<string, { correct: number; total: number; accuracy: number }>;
  sloBreakdown?: Record<string, { code: string; title: string; titleUr: string | null; correct: number; total: number; accuracy: number }>;
  weakSlos?: { code: string; title: string; titleUr: string | null; accuracy: number }[];
  strongSlos?: { code: string; title: string; titleUr: string | null; accuracy: number }[];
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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [roll, setRoll] = useState("");
  const [code, setCode] = useState("");
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [remaining, setRemaining] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/mock/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Exam not found");
        setExam(data.exam);
        setQuestions([]);
        setCode(prefillAccessCode(window.location.search));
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
  const dual = isDualMedium(exam?.medium);
  const dir = dual ? "ltr" : lang === "en" && current && !englishCopy(current.stemEn, current.stemUr) ? "rtl" : dirFor(lang);
  const labels = optionLabels(dual ? "en" : lang);

  const stem = useMemo(() => {
    if (!current) return "";
    if (dual) return englishCopy(current.stemEn, current.stemUr) || current.stemEn;
    if (lang === "ur") return current.stemUr || current.stemEn;
    if (lang === "ar") return current.stemAr || current.stemEn;
    return englishCopy(current.stemEn, current.stemUr) || current.stemUr || current.stemEn;
  }, [current, dual, lang]);

  const stemUr = dual && current ? current.stemUr || "" : "";
  const stemAr = dual && exam?.medium === "dual_en_ar" && current ? current.stemAr || "" : "";

  const options = useMemo(() => {
    if (!current) return [];
    if (dual) {
      return hasEnglishOptions(current.optionsEn, current.optionsUr)
        ? englishOptionCopies(current.optionsEn, current.optionsUr)
        : current.optionsEn || [];
    }
    if (lang === "ur") return current.optionsUr || current.optionsEn || [];
    if (lang === "ar") return current.optionsAr || current.optionsEn || [];
    return hasEnglishOptions(current.optionsEn, current.optionsUr)
      ? englishOptionCopies(current.optionsEn, current.optionsUr)
      : current.optionsUr || current.optionsEn || [];
  }, [current, dual, lang]);

  async function start(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Full name is required");
      return;
    }
    if (!code.trim()) {
      setError("Access code is required");
      return;
    }
    const res = await fetch(`/api/mock/${params.id}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentName: name, studentEmail: email, studentRoll: roll, accessCode: code }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not start");
      return;
    }
    setQuestions(data.questions ?? []);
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

  if (error && !exam) return <p className="app-canvas p-8 text-[var(--th-danger)]">{error}</p>;
  if (!exam) return <p className="app-canvas p-8 text-[var(--th-text-2)]">Loading exam…</p>;

  if (result) {
    return (
      <div className="app-canvas mx-auto max-w-4xl space-y-5 px-4 py-8">
        <GlassCard3D className="p-6" tilt={false}>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent-2)]">Auto-graded result</p>
          <h1 className="text-2xl font-bold text-[var(--th-text)]">{result.examTitle}</h1>
          <p className="mt-2 text-4xl font-black text-[var(--th-accent)]">
            {result.score}/{result.totalMarks} · {result.percentage}%
          </p>
          <p className="text-sm text-[var(--th-text-2)]">Time spent: {result.timeSpentSeconds}s</p>
        </GlassCard3D>
        <GlassCard3D className="p-6" tilt={false}>
          <h2 className="mb-3 font-semibold text-[var(--th-text)]">Parent / school scorecard</h2>
          <p className="text-sm text-[var(--th-text-2)]">
            Score {result.score}/{result.totalMarks} · {result.percentage}% 
          </p>
          <p className="font-urdu mt-1 text-[var(--th-text)]" dir="rtl">
            اسکور {result.score}/{result.totalMarks} · {result.percentage}%
          </p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase text-[var(--th-danger)]">Weak SLOs (&lt; 60%)</p>
              {(result.weakSlos ?? []).map((s) => (
                <p key={s.code} className="text-sm text-[var(--th-text)]">
                  {s.code} · {s.title} · {s.accuracy}%
                </p>
              ))}
              {!(result.weakSlos ?? []).length ? <p className="text-sm text-[var(--th-text-2)]">None</p> : null}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-[var(--th-accent-2)]">Strong SLOs (≥ 80%)</p>
              {(result.strongSlos ?? []).map((s) => (
                <p key={s.code} className="text-sm text-[var(--th-text)]">
                  {s.code} · {s.title} · {s.accuracy}%
                </p>
              ))}
              {!(result.strongSlos ?? []).length ? <p className="text-sm text-[var(--th-text-2)]">None</p> : null}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              className="btn-emerald px-3 py-2 text-sm"
              target="_blank"
              rel="noreferrer"
              href={`https://wa.me/?text=${encodeURIComponent(
                `Miqyas Pro scorecard\n${result.examTitle}\nScore: ${result.score}/${result.totalMarks} (${result.percentage}%)\nWeak SLOs: ${(result.weakSlos ?? []).map((s) => s.title).join(", ") || "None"}\nStrong SLOs: ${(result.strongSlos ?? []).map((s) => s.title).join(", ") || "None"}\nاسکور: ${result.percentage}%\nکمزور اسباق: ${(result.weakSlos ?? []).map((s) => s.titleUr || s.title).join("، ") || "کوئی نہیں"}\nPractice: /practice`,
              )}`}
            >
              Share via WhatsApp
            </a>
            <button
              type="button"
              className="btn-ghost px-3 py-2 text-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(
                  `${result.examTitle} · ${result.score}/${result.totalMarks} (${result.percentage}%) · Weak: ${(result.weakSlos ?? []).map((s) => s.title).join(", ") || "None"}`,
                );
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy Scorecard"}
            </button>
          </div>
        </GlassCard3D>
        <GlassCard3D className="p-6" tilt={false}>
          <h2 className="mb-3 font-semibold text-[var(--th-text)]">Chapter / topic accuracy</h2>
          <div className="space-y-3">
            {Object.entries(result.breakdown).map(([chapter, row]) => (
              <div key={chapter}>
                <div className="flex justify-between text-sm text-[var(--th-text)]">
                  <span>{chapter}</span>
                  <span>
                    {row.correct}/{row.total} · {row.accuracy}%
                  </span>
                </div>
                <div className="quota-track mt-1 h-2.5 overflow-hidden rounded-full">
                  <div className="quota-fill h-full rounded-full" style={{ width: `${row.accuracy}%` }} />
                </div>
              </div>
            ))}
          </div>
        </GlassCard3D>
        <div className="space-y-3">
          {result.review.map((item, i) => {
            const reviewLang = result.language;
            const reviewDual = isDualMedium(exam.medium);
            const reviewDir = reviewDual ? "ltr" : dirFor(reviewLang);
            const reviewStem = reviewDual
              ? englishCopy(item.stemEn, item.stemUr) || item.stemEn
              : reviewLang === "ur"
                ? item.stemUr || item.stemEn
                : reviewLang === "ar"
                  ? item.stemAr || item.stemEn
                  : englishCopy(item.stemEn, item.stemUr) || item.stemUr || item.stemEn;
            return (
              <GlassCard3D key={item.questionId} className={`p-4 ${item.isCorrect ? "ring-1 ring-[var(--th-highlight)]" : "ring-1 ring-[var(--th-pop)]"}`} tilt={false}>
                <p className="text-xs text-[var(--th-text-2)]">
                  Q{i + 1} · {item.chapterName} · {item.isCorrect ? "Correct" : "Incorrect"}
                </p>
                <p className={`${fontFor(reviewDual ? "en" : reviewLang)} text-[var(--th-text)]`} dir={reviewDir}>
                  <BidiMath text={reviewStem} dir={reviewDir} />
                </p>
                {reviewDual && item.stemUr ? (
                  <p className="font-urdu mt-1 text-[var(--th-text)]" dir="rtl">
                    <BidiMath text={item.stemUr} dir="rtl" />
                  </p>
                ) : null}
                <p className="mt-2 text-sm text-[var(--th-text-2)]">
                  Your answer: {item.selectedOptionIndex === null ? "—" : optionLabels(reviewLang)[item.selectedOptionIndex]} ·
                  Correct: {item.correctOptionIndex === null ? "—" : optionLabels(reviewLang)[item.correctOptionIndex]}
                </p>
                {item.explanationEn || item.explanationAr ? (
                  <p className="mt-1 text-sm text-[var(--th-text-2)]">
                    <BidiMath text={reviewLang === "ar" ? item.explanationAr || item.explanationEn : item.explanationEn} dir={reviewDir} />
                  </p>
                ) : null}
              </GlassCard3D>
            );
          })}
        </div>
      </div>
    );
  }

  if (!attemptId) {
    return (
      <div className="app-canvas flex min-h-screen items-center justify-center px-4">
        <form onSubmit={start} className="glass-panel w-full max-w-md space-y-3 p-6">
          <h1 className="text-xl font-bold text-[var(--th-text)]">{exam.title}</h1>
          <p className="text-sm text-[var(--th-text-2)]">
            {exam.durationMinutes} minutes · {exam.questionCount ?? questions.length} questions · {exam.totalMarks} marks
          </p>
          <label className="block text-sm text-[var(--th-text)]">
            Access code
            <input className="mt-1 w-full rounded-xl px-3 py-2" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
          </label>
          <label className="block text-sm text-[var(--th-text)]">
            Full name
            <input className="mt-1 w-full rounded-xl px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-sm text-[var(--th-text)]">
            Roll number <span className="text-[var(--th-text-2)]">(optional)</span>
            <input className="mt-1 w-full rounded-xl px-3 py-2" value={roll} onChange={(e) => setRoll(e.target.value)} />
          </label>
          <label className="block text-sm text-[var(--th-text)]">
            Email <span className="text-[var(--th-text-2)]">(optional)</span>
            <input className="mt-1 w-full rounded-xl px-3 py-2" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          {error ? <p className="text-sm text-[var(--th-danger)]">{error}</p> : null}
          <WhatsAppShareButton
            share={{
              title: exam.title,
              marks: exam.totalMarks,
              url: mockSharePath(exam.id, code),
              mockUrl: mockSharePath(exam.id, code),
            }}
          />
          <button className="btn-primary w-full py-2.5">Begin timed exam</button>
        </form>
      </div>
    );
  }

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");

  return (
    <div className="app-canvas min-h-screen">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--th-border)] bg-[var(--glass-bg-strong)] px-4 py-3 backdrop-blur-xl">
        <div>
          <p className="text-sm font-semibold text-[var(--th-text)]">{exam.title}</p>
          <p className="text-xs text-[var(--th-text-2)]">
            Question {index + 1} of {questions.length}
          </p>
        </div>
        <div className="glass-panel rounded-xl px-3 py-2 font-mono text-[var(--th-text)]">
          {mm}:{ss}
        </div>
      </header>
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-5 lg:grid-cols-[1fr_220px]">
        <section className={`glass-panel p-5 ${fontFor(lang)}`} dir={dir}>
          {current ? (
            <>
              <p className="text-lg leading-8">
                <BidiMath text={stem} dir={dir} />
              </p>
              {stemUr ? (
                <p className="font-urdu mt-2 text-lg leading-8" dir="rtl">
                  <BidiMath text={stemUr} dir="rtl" />
                </p>
              ) : null}
              {stemAr ? (
                <p className="mt-2 text-lg leading-8" dir="rtl">
                  <BidiMath text={stemAr} dir="rtl" />
                </p>
              ) : null}
              <div className="mt-4 space-y-2">
                {options.map((opt, i) => {
                  const urduOpt = dual ? current.optionsUr?.[i] : "";
                  const arabicOpt = dual && exam?.medium === "dual_en_ar" ? current.optionsAr?.[i] : "";
                  return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [current.id]: i }))}
                    className={`flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left text-[var(--th-text)] ${
                      answers[current.id] === i ? "border-[var(--th-accent)] bg-[var(--th-highlight-soft)]" : "border-[var(--th-border)] bg-[var(--th-surface)]"
                    }`}
                  >
                    <span className="font-semibold">{labels[i]}</span>
                    <span className="min-w-0 flex-1">
                      <BidiMath text={opt} dir={dir} />
                      {urduOpt ? (
                        <span className="font-urdu mt-1 block" dir="rtl">
                          <BidiMath text={urduOpt} dir="rtl" />
                        </span>
                      ) : null}
                      {arabicOpt ? (
                        <span className="mt-1 block" dir="rtl">
                          <BidiMath text={arabicOpt} dir="rtl" />
                        </span>
                      ) : null}
                    </span>
                  </button>
                  );
                })}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" disabled={index === 0} onClick={() => setIndex((i) => i - 1)} className="btn-ghost px-3 py-2 text-sm">
                  Previous
                </button>
                <button
                  type="button"
                  disabled={index === questions.length - 1}
                  onClick={() => setIndex((i) => i + 1)}
                  className="btn-ghost px-3 py-2 text-sm"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() => setFlagged((prev) => ({ ...prev, [current.id]: !prev[current.id] }))}
                  className="btn-ghost px-3 py-2 text-sm"
                >
                  {flagged[current.id] ? "Unflag" : "Flag"}
                </button>
                <button type="button" onClick={() => submit()} className="btn-emerald px-4 py-2 text-sm">
                  Submit exam
                </button>
              </div>
            </>
          ) : null}
        </section>
        <aside className="glass-panel p-4">
          <p className="mb-3 text-sm font-semibold text-[var(--th-text)]">Palette</p>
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
                      ? "bg-[#fde68a] text-slate-900"
                      : answered
                        ? "bg-[var(--th-accent-2)] text-white shadow-[0_0_16px_rgba(16,185,129,0.45)]"
                        : i === index
                          ? "bg-[var(--th-accent)] text-white shadow-[0_0_16px_rgba(99,102,241,0.45)]"
                          : "bg-[var(--th-highlight-soft)] text-[var(--th-text)]"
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
