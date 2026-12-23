"use client";

import { BidiMath, dirFor, fontFor, optionLabels } from "./BidiMath";
import { OmrSheet } from "./OmrSheet";
import { QrMark } from "./QrMark";
import type { Medium, QuestionDTO } from "@/lib/types";

type PreviewQuestion = QuestionDTO & {
  marksOverride?: number | null;
  displayType?: "mcq" | "short" | "long";
};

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

function AnswerSpace({ style }: { style: string }) {
  if (style === "ruled") {
    return (
      <div className="mt-2 space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-5 border-b border-slate-400" />
        ))}
      </div>
    );
  }
  if (style === "boxes") {
    return (
      <div className="mt-2 grid grid-cols-8 gap-1">
        {Array.from({ length: 16 }).map((_, i) => (
          <div key={i} className="h-6 border border-slate-500" />
        ))}
      </div>
    );
  }
  if (style === "shaded") {
    return <div className="mt-2 h-16 rounded bg-slate-200" />;
  }
  return <div className="mt-2 h-10" />;
}

function QuestionBlock({
  q,
  index,
  lang,
  showAnswerKey,
  answerSpace,
}: {
  q: PreviewQuestion;
  index: number;
  lang: "en" | "ur" | "ar";
  showAnswerKey: boolean;
  answerSpace: string;
}) {
  const dir = dirFor(lang);
  const labels = optionLabels(lang);
  const type = q.displayType ?? q.questionType;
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
      {type === "mcq" && (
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
      {type !== "mcq" ? <AnswerSpace style={answerSpace} /> : null}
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
  setLabel,
  qrValue,
  orPairing = false,
  answerSpace = "normal",
  twoUp = false,
  showRubric = false,
  showAnswerKeySheet = false,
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
  setLabel?: string;
  qrValue?: string;
  orPairing?: boolean;
  answerSpace?: string;
  twoUp?: boolean;
  showRubric?: boolean;
  showAnswerKeySheet?: boolean;
}) {
  const dualUr = medium === "dual_en_ur";
  const dualAr = medium === "dual_en_ar";
  const singleLang: "en" | "ur" | "ar" =
    medium === "ur" ? "ur" : medium === "ar" ? "ar" : "en";

  return (
    <div
      className={`a4-sheet relative mx-auto overflow-hidden bg-white text-slate-900 ${twoUp ? "two-up-sheet" : ""}`}
      style={{ padding: `${marginMm}mm` }}
    >
      {watermarkText ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ opacity: 0.07 }}>
          <span className="rotate-[-28deg] text-6xl font-black tracking-widest">{watermarkText}</span>
        </div>
      ) : null}
      <header className="relative mb-5 border-b-2 border-indigo-800 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 text-center">
            <div className="text-xs uppercase tracking-[0.2em] text-indigo-700">Miqyas Pro</div>
            <h1 className="mt-1 text-xl font-bold">{instituteName}</h1>
            <h2 className="text-lg font-semibold">{title || "Untitled paper"}</h2>
            {subtitle ? <p className="text-sm text-slate-600">{subtitle}</p> : null}
            {setLabel ? <p className="mt-1 text-sm font-bold">Set {setLabel}</p> : null}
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
          </div>
          {qrValue ? <QrMark value={qrValue} /> : null}
        </div>
      </header>

      <div
        className={`relative ${
          twoUp || (layoutMode === "2-P" && !dualUr && !dualAr) ? "columns-2 gap-8" : ""
        }`}
      >
        {questions.map((q, index) => {
          const subjective = (q.displayType ?? q.questionType) !== "mcq";
          const showOr = orPairing && subjective && index % 2 === 1;
          return (
            <div key={`${q.id}-${index}`}>
              {showOr ? (
                <p className="my-2 text-center text-sm font-bold tracking-wide">
                  OR / یا / أو
                </p>
              ) : null}
              {dualUr || dualAr ? (
                <div className="mb-5 grid grid-cols-2 gap-4 border-b border-dashed border-slate-200 pb-4">
                  <QuestionBlock q={q} index={index} lang="en" showAnswerKey={showAnswerKey} answerSpace={answerSpace} />
                  <QuestionBlock
                    q={q}
                    index={index}
                    lang={dualUr ? "ur" : "ar"}
                    showAnswerKey={showAnswerKey}
                    answerSpace={answerSpace}
                  />
                </div>
              ) : (
                <QuestionBlock
                  q={q}
                  index={index}
                  lang={singleLang}
                  showAnswerKey={showAnswerKey}
                  answerSpace={answerSpace}
                />
              )}
            </div>
          );
        })}
        {!questions.length && (
          <p className="py-16 text-center text-sm text-slate-400">
            Select chapters and questions to preview the A4 paper.
          </p>
        )}
      </div>

      {showOmrSheet && questions.some((q) => (q.displayType ?? q.questionType) === "mcq") ? (
        <OmrSheet title={`${title}${setLabel ? ` · Set ${setLabel}` : ""}`} count={questions.filter((q) => (q.displayType ?? q.questionType) === "mcq").length} />
      ) : null}

      {showAnswerKeySheet ? (
        <section className="print-break mt-8 border-t-2 border-slate-800 pt-4">
          <h2 className="text-center text-lg font-bold">Answer Key {setLabel ? `· Set ${setLabel}` : ""}</h2>
          <ol className="mt-3 space-y-1 text-sm">
            {questions.map((q, i) => (
              <li key={q.id}>
                {i + 1}. {q.answerKeyEn || (q.correctOptionIndex !== null ? String.fromCharCode(65 + q.correctOptionIndex) : "—")}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {showRubric ? (
        <section className="print-break mt-8">
          <h2 className="mb-2 text-center text-lg font-bold">Marking Rubric</h2>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="border border-slate-400 p-1">Q</th>
                <th className="border border-slate-400 p-1">SLO / Topic</th>
                <th className="border border-slate-400 p-1">Marks</th>
                <th className="border border-slate-400 p-1">Criteria</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q, i) => (
                <tr key={q.id}>
                  <td className="border border-slate-400 p-1">{i + 1}</td>
                  <td className="border border-slate-400 p-1">{q.chapterName ?? "General"}</td>
                  <td className="border border-slate-400 p-1">{q.marksOverride ?? q.marks}</td>
                  <td className="border border-slate-400 p-1">
                    {q.questionType === "mcq" ? "1 mark for the correct option" : "Award marks for method, accuracy and conclusion"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
