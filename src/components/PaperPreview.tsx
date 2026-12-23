"use client";

import { BidiMath, dirFor, fontFor, optionLabels } from "./BidiMath";
import { OmrSheet } from "./OmrSheet";
import type { Medium, QuestionDTO } from "@/lib/types";

type PreviewQuestion = QuestionDTO & { marksOverride?: number | null };

function stemFor(q: PreviewQuestion, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return q.stemUr || q.stemEn;
  if (lang === "ar") return q.stemAr || q.stemEn;
  return q.stemEn;
}

function optionsFor(q: PreviewQuestion, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return q.optionsUr || q.optionsEn;
  if (lang === "ar") return q.optionsAr || q.optionsEn;
  return q.optionsEn;
}

function QuestionBlock({
  q,
  index,
  lang,
  showAnswerKey,
}: {
  q: PreviewQuestion;
  index: number;
  lang: "en" | "ur" | "ar";
  showAnswerKey: boolean;
}) {
  const dir = dirFor(lang);
  const labels = optionLabels(lang);
  const options = optionsFor(q, lang) ?? [];
  return (
    <article className={`mb-4 ${fontFor(lang)}`} dir={dir}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-[15px] leading-7">
          <bdi dir="ltr" className="mr-1 font-semibold">
            {index + 1}.
          </bdi>
          <BidiMath text={stemFor(q, lang)} dir={dir} />
        </div>
        <bdi dir="ltr" className="shrink-0 text-xs text-slate-500">
          [{q.marksOverride ?? q.marks}]
        </bdi>
      </div>
      {q.questionType === "mcq" && (
        <ol className="mt-2 space-y-1">
          {options.map((opt, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <bdi dir={dir} className="w-8 shrink-0 font-semibold">
                {labels[i] ?? i + 1})
              </bdi>
              <BidiMath text={opt} dir={dir} />
            </li>
          ))}
        </ol>
      )}
      {showAnswerKey && (
        <p className="mt-1 text-xs text-emerald-700">
          Answer:{" "}
          <BidiMath
            text={
              lang === "ur"
                ? q.answerKeyUr || q.answerKeyEn
                : lang === "ar"
                  ? q.answerKeyAr || q.answerKeyEn
                  : q.answerKeyEn
            }
            dir={dir}
          />
        </p>
      )}
    </article>
  );
}

export function PaperPreview({
  instituteName,
  title,
  subtitle,
  medium,
  layoutMode,
  watermarkText,
  showAnswerKey,
  showOmrSheet,
  totalMarks,
  questions,
  marginMm = 12,
}: {
  instituteName: string;
  title: string;
  subtitle?: string;
  medium: Medium;
  layoutMode: "1-P" | "2-P";
  watermarkText?: string | null;
  showAnswerKey: boolean;
  showOmrSheet: boolean;
  totalMarks: number;
  questions: PreviewQuestion[];
  marginMm?: number;
}) {
  const dualUr = medium === "dual_en_ur";
  const dualAr = medium === "dual_en_ar";
  const singleLang: "en" | "ur" | "ar" =
    medium === "ur" ? "ur" : medium === "ar" ? "ar" : "en";

  return (
    <div
      className="a4-sheet relative mx-auto overflow-hidden bg-white text-slate-900"
      style={{ padding: `${marginMm}mm` }}
    >
      {watermarkText ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.07]">
          <span className="rotate-[-28deg] text-6xl font-black tracking-widest">{watermarkText}</span>
        </div>
      ) : null}
      <header className="relative mb-5 border-b-2 border-indigo-800 pb-3 text-center">
        <div className="text-xs uppercase tracking-[0.2em] text-indigo-700">Miqyas Pro</div>
        <h1 className="mt-1 text-xl font-bold">{instituteName}</h1>
        <h2 className="text-lg font-semibold">{title || "Untitled paper"}</h2>
        {subtitle ? <p className="text-sm text-slate-600">{subtitle}</p> : null}
        <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-600">
          <span>
            Time: <bdi dir="ltr">______</bdi>
          </span>
          <span>
            Total marks: <bdi dir="ltr">{totalMarks}</bdi>
          </span>
          <span>
            Medium: <bdi dir="ltr">{medium}</bdi>
          </span>
        </div>
      </header>

      <div
        className={`relative ${layoutMode === "2-P" && !dualUr && !dualAr ? "columns-2 gap-8" : ""}`}
      >
        {questions.map((q, index) =>
          dualUr || dualAr ? (
            <div key={q.id} className="mb-5 grid grid-cols-2 gap-4 border-b border-dashed border-slate-200 pb-4">
              <QuestionBlock q={q} index={index} lang="en" showAnswerKey={showAnswerKey} />
              <QuestionBlock
                q={q}
                index={index}
                lang={dualUr ? "ur" : "ar"}
                showAnswerKey={showAnswerKey}
              />
            </div>
          ) : (
            <QuestionBlock
              key={q.id}
              q={q}
              index={index}
              lang={singleLang}
              showAnswerKey={showAnswerKey}
            />
          ),
        )}
        {!questions.length && (
          <p className="py-16 text-center text-sm text-slate-400">
            Select chapters and questions to preview the A4 paper.
          </p>
        )}
      </div>

      {showOmrSheet && questions.some((q) => q.questionType === "mcq") ? (
        <OmrSheet title={title} count={questions.filter((q) => q.questionType === "mcq").length} />
      ) : null}
    </div>
  );
}
