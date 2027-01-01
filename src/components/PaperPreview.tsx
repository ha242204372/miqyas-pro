"use client";

import { BidiMath, optionLabels } from "./BidiMath";
import { OmrSheet } from "./OmrSheet";
import { englishCopy, englishOptionCopies, hasEnglishOptions } from "@/lib/english-copy";
import { chaptersFromQuestions } from "@/lib/paper-chapters";
import type { Medium, QuestionDTO } from "@/lib/types";

type PreviewQuestion = QuestionDTO & {
  marksOverride?: number | null;
  displayType?: "mcq" | "short" | "long";
};

function stemFor(q: PreviewQuestion, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return q.stemUr || q.stemEn;
  if (lang === "ar") return q.stemAr || q.stemEn;
  return englishCopy(q.stemEn, q.stemUr) || q.stemUr || q.stemEn;
}

function optionsFor(q: PreviewQuestion, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return q.optionsUr || q.optionsEn;
  if (lang === "ar") return q.optionsAr || q.optionsEn;
  const english = englishOptionCopies(q.optionsEn, q.optionsUr);
  return hasEnglishOptions(q.optionsEn, q.optionsUr) ? english : q.optionsUr || q.optionsEn;
}

function stemDir(q: PreviewQuestion, lang: "en" | "ur" | "ar") {
  if (lang !== "en") return "rtl" as const;
  return englishCopy(q.stemEn, q.stemUr) ? ("ltr" as const) : ("rtl" as const);
}

function todayLabel() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${now.getFullYear()}`;
}

function answerLetter(q: PreviewQuestion) {
  if (q.correctOptionIndex === null || q.correctOptionIndex === undefined) return "—";
  return String.fromCharCode(65 + q.correctOptionIndex);
}

function AcademyEmblem() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#1e293b" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#f8fafc" strokeWidth="2" />
      <path d="M20 40V24h7.2c5.2 0 8.4 2.8 8.4 7.2S32.4 38.4 27.2 38.4H25V40H20zm5-6.2h1.6c2.2 0 3.4-1.1 3.4-2.8s-1.2-2.8-3.4-2.8H25v5.6z" fill="#fff" />
      <path d="M38 40V24h5.4c4.6 0 7.4 2.5 7.4 6.4 0 2.5-1.2 4.4-3.3 5.4L51 40h-5.6l-3.2-5.6H41.4V40H38zm3.4-9.6h1.4c1.8 0 2.8-.8 2.8-2.2s-1-2.2-2.8-2.2h-1.4v4.4z" fill="#a7f3d0" />
    </svg>
  );
}

function AnswerSpace({ style }: { style: string }) {
  if (style === "ruled") {
    return (
      <div className="mt-1 space-y-1">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-4 border-b border-slate-400" />
        ))}
      </div>
    );
  }
  if (style === "boxes") {
    return (
      <div className="mt-1 grid grid-cols-8 gap-1">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-5 border border-slate-500" />
        ))}
      </div>
    );
  }
  if (style === "shaded") return <div className="mt-1 h-10 rounded bg-slate-200" />;
  return <div className="mt-1 h-6" />;
}

function SectionBanner({
  number,
  instruction,
  count,
  marks,
}: {
  number: number;
  instruction: string;
  count: number;
  marks: number;
}) {
  return (
    <div className="mb-2 mt-3 flex items-center justify-between gap-2 border-b-[1.5px] border-[#cbd5e1] pb-1">
      <span className="bg-[#334155] px-2 py-0.5 text-[11px] font-bold text-white">Question No. {number}</span>
      <span className="flex-1 text-center text-[12px] font-bold text-slate-900">{instruction}</span>
      <span className="bg-[#cbd5e1] px-2 py-0.5 text-[11px] font-bold text-slate-900">
        {count} x {marks} = {count * marks}
      </span>
    </div>
  );
}

function McqRow({
  q,
  index,
  medium,
  showAnswerKey,
}: {
  q: PreviewQuestion;
  index: number;
  medium: Medium;
  showAnswerKey: boolean;
}) {
  const dualUr = medium === "dual_en_ur";
  const dualAr = medium === "dual_en_ar";
  const lang: "en" | "ur" | "ar" = medium === "ur" ? "ur" : medium === "ar" ? "ar" : "en";
  const labels = optionLabels(lang);
  const options = optionsFor(q, lang) ?? [];
  return (
    <article className="paper-question-row mb-1.5 flex gap-2">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#e2e8f0] text-[11px] font-bold text-slate-900">
        {index + 1}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] leading-snug text-[#0f172a]">
          <BidiMath text={stemFor(q, lang)} dir={stemDir(q, lang)} />
        </div>
        {dualUr && q.stemUr && englishCopy(q.stemEn, q.stemUr) ? (
          <div className="font-urdu mt-1 mb-1.5 block w-full pt-1 pb-1 text-right text-[12px] text-[#0f172a]" dir="rtl">
            {q.stemUr}
          </div>
        ) : null}
        {dualAr && q.stemAr ? (
          <div className="mt-0.5 block w-full text-right text-[12px] leading-snug text-[#0f172a]" dir="rtl">
            {q.stemAr}
          </div>
        ) : null}
        <div className="mt-0.5 grid grid-cols-4 gap-x-2 gap-y-0.5">
          {(dualUr || dualAr
            ? hasEnglishOptions(q.optionsEn, q.optionsUr)
              ? englishOptionCopies(q.optionsEn, q.optionsUr)
              : q.optionsUr ?? options
            : options
          ).map((opt, i) => (
            <div key={i} className="min-w-0 text-[11.5px] leading-snug text-slate-900">
              <bdi className="mr-1 font-bold">({(dualUr || dualAr ? ["A", "B", "C", "D"] : labels)[i] ?? String.fromCharCode(65 + i)})</bdi>
              <span>{opt}</span>
            </div>
          ))}
        </div>
        {showAnswerKey ? (
          <p className="mt-0.5 text-[10px] text-emerald-800">
            {answerLetter(q)} · {englishCopy(q.answerKeyEn, q.answerKeyUr) || q.answerKeyUr || "—"}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function SubjectiveRow({
  q,
  index,
  medium,
  answerSpace,
  showAnswerKey,
}: {
  q: PreviewQuestion;
  index: number;
  medium: Medium;
  answerSpace: string;
  showAnswerKey: boolean;
}) {
  const lang: "en" | "ur" | "ar" = medium === "ur" ? "ur" : medium === "ar" ? "ar" : "en";
  return (
    <article className="paper-question-row mb-2 flex gap-2">
      <div className="flex h-6 w-6 shrink-0 items-center justify-center bg-[#e2e8f0] text-[11px] font-bold text-slate-900">
        {index + 1}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] leading-snug text-[#0f172a]">
          <BidiMath text={stemFor(q, lang)} dir={stemDir(q, lang)} />
        </div>
        {(medium === "dual_en_ur" && q.stemUr && englishCopy(q.stemEn, q.stemUr)) || (medium === "dual_en_ar" && q.stemAr) ? (
          <div className="font-urdu mt-1 mb-1 text-right text-[12px] leading-[2.1]" dir="rtl">
            {medium === "dual_en_ar" ? q.stemAr || "" : q.stemUr || ""}
          </div>
        ) : null}
        <AnswerSpace style={answerSpace} />
        {showAnswerKey ? <p className="text-[10px] text-emerald-800">{q.answerKeyEn || "—"}</p> : null}
      </div>
    </article>
  );
}

export function AnswerKeyGrid({ questions }: { questions: PreviewQuestion[] }) {
  return (
    <section className="mt-4">
      <div className="mb-2 border-b border-[#cbd5e1] pb-1">
        <span className="bg-[#334155] px-2 py-0.5 text-[11px] font-bold text-white">Answer Key</span>
      </div>
      <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-x-1 gap-y-1 text-[11px] text-slate-900">
        {questions.map((q, i) => (
          <div key={q.id} className="whitespace-nowrap">
            <bdi className="font-bold">{i + 1}</bdi> {answerLetter(q)}
          </div>
        ))}
      </div>
    </section>
  );
}

export function PaperPreview({
  instituteName,
  instituteAddress,
  logoData,
  classLabel,
  subjectLabel,
  title,
  subtitle,
  medium,
  watermarkText,
  showAnswerKey,
  showOmrSheet,
  totalMarks,
  questions,
  marginMm = 10,
  setLabel,
  answerSpace = "normal",
  showAnswerKeySheet = false,
  answerKeyOnly = false,
  durationLabel = "—",
  freeWatermark = false,
}: {
  instituteName: string;
  instituteAddress?: string | null;
  logoData?: string | null;
  classLabel?: string;
  subjectLabel?: string;
  title: string;
  subtitle?: string;
  medium: Medium;
  layoutMode?: "1-P" | "2-P";
  watermarkText?: string | null;
  showAnswerKey: boolean;
  showOmrSheet: boolean;
  totalMarks: number;
  questions: PreviewQuestion[];
  marginMm?: number;
  setLabel?: string;
  qrValue?: string;
  orPairing?: boolean;
  answerSpace?: string;
  twoUp?: boolean;
  showAnswerKeySheet?: boolean;
  answerKeyOnly?: boolean;
  durationLabel?: string;
  freeWatermark?: boolean;
}) {
  const sections = [
    {
      number: 1,
      type: "mcq" as const,
      instruction: "Choose the correct answer.",
      items: questions.filter((q) => (q.displayType ?? q.questionType) === "mcq"),
    },
    {
      number: 2,
      type: "short" as const,
      instruction: "Write short answers to the following questions.",
      items: questions.filter((q) => (q.displayType ?? q.questionType) === "short"),
    },
    {
      number: 3,
      type: "long" as const,
      instruction: "Attempt detailed questions as directed.",
      items: questions.filter((q) => (q.displayType ?? q.questionType) === "long"),
    },
  ].filter((section) => section.items.length);

  const classSubject = [classLabel, subjectLabel ? `(${subjectLabel})` : ""].filter(Boolean).join(" ") || subtitle || title;
  const paperChapters = chaptersFromQuestions(questions);
  const mcqCount = questions.filter((q) => (q.displayType ?? q.questionType) === "mcq").length;
  let runningIndex = 0;

  return (
    <div className="a4-sheet relative mx-auto overflow-hidden bg-white text-slate-900" style={{ padding: `${marginMm}mm` }}>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ opacity: 0.08 }}>
        {logoData ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoData} alt="" className="h-40 w-40 rounded-full object-cover" />
        ) : (
          <span className="text-5xl font-black tracking-widest text-slate-700">{watermarkText || instituteName}</span>
        )}
      </div>
      {freeWatermark ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rotate-[-28deg] text-4xl font-semibold tracking-wide text-slate-300/80">Made free with Miqyas Pro</span>
        </div>
      ) : null}

      <header className="relative mb-2">
        <div className="grid grid-cols-[64px_1fr_150px] items-center gap-3">
          <div className="h-16 w-16 overflow-hidden rounded-full">
            {logoData ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logoData} alt="" className="h-16 w-16 rounded-full object-cover" />
            ) : (
              <AcademyEmblem />
            )}
          </div>
          <div className="text-center">
            <h1 className="text-xl font-bold uppercase tracking-wide text-slate-900">{instituteName}</h1>
            <p className="text-xs text-slate-600">{instituteAddress || subtitle || title}</p>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between rounded-full bg-[#f1f5f9] px-3 py-1">
              <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-500">M A R K S</span>
              <bdi className="text-sm font-bold text-slate-900">{totalMarks}</bdi>
            </div>
            <div className="flex items-center justify-between rounded-full bg-[#f1f5f9] px-3 py-1">
              <span className="text-[9px] font-semibold tracking-[0.18em] text-slate-500">T I M E</span>
              <bdi className="text-sm font-bold text-slate-900">{durationLabel}</bdi>
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between rounded-full border-[1.5px] border-[#1e293b] px-3.5 py-1">
          <span className="text-sm font-bold text-slate-900">{classSubject}</span>
          <span className="rounded-full bg-[#334155] px-3 py-0.5 text-xs font-semibold text-white">
            {todayLabel()}
            {setLabel ? ` · Set ${setLabel}` : ""}
          </span>
        </div>
        {paperChapters.length === 1 ? (
          <p className="mt-1 text-center text-[11px] font-semibold text-slate-800">
            {paperChapters[0].number ? `Ch. ${paperChapters[0].number}: ${paperChapters[0].name}` : paperChapters[0].name}
          </p>
        ) : null}
        {paperChapters.length > 1 ? (
          <div className="mt-1 flex flex-wrap justify-center gap-1">
            {paperChapters.map((chapter) => (
              <span key={`${chapter.number}-${chapter.name}`} className="max-w-full rounded-full border border-slate-300 px-2 py-0.5 text-[10px] leading-snug text-slate-800">
                {chapter.number ? `Ch. ${chapter.number}` : "Ch."} · {chapter.name}
              </span>
            ))}
          </div>
        ) : null}

        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[12px] text-slate-900">
          <span>Name ..........................</span>
          <span>Roll No ..............</span>
          <span>Section ..............</span>
        </div>
      </header>

      {answerKeyOnly ? (
        <AnswerKeyGrid questions={questions} />
      ) : (
        <div className="relative">
          {sections.map((section) => {
            const marks = section.items[0]?.marksOverride ?? section.items[0]?.marks ?? 1;
            return (
              <section key={section.type}>
                <SectionBanner number={section.number} instruction={section.instruction} count={section.items.length} marks={marks} />
                {section.items.map((q) => {
                  const index = runningIndex;
                  runningIndex += 1;
                  return section.type === "mcq" ? (
                    <McqRow key={q.id} q={q} index={index} medium={medium} showAnswerKey={showAnswerKey && !showAnswerKeySheet} />
                  ) : (
                    <SubjectiveRow key={q.id} q={q} index={index} medium={medium} answerSpace={answerSpace} showAnswerKey={showAnswerKey && !showAnswerKeySheet} />
                  );
                })}
              </section>
            );
          })}
          {!questions.length ? <p className="py-16 text-center text-sm text-slate-400">Select chapters and questions to preview the A4 paper.</p> : null}
        </div>
      )}

      {showOmrSheet && !answerKeyOnly && mcqCount > 0 ? (
        <OmrSheet title={`${title}${setLabel ? ` · Set ${setLabel}` : ""}`} count={mcqCount} />
      ) : null}

      {showAnswerKeySheet && !answerKeyOnly ? <AnswerKeyGrid questions={questions} /> : null}
      {freeWatermark ? <p className="relative mt-3 text-center text-[10px] text-slate-400">Made free with Miqyas Pro</p> : null}
    </div>
  );
}
