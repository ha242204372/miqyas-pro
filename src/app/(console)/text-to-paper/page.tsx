"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { PaperPreview } from "@/components/PaperPreview";
import { ScaledPreview } from "@/components/ScaledPreview";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import { formatPaperDuration } from "@/lib/paper-duration";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";
import { paperFromTextToPaper, parseTextToPaper, TEXT_TO_PAPER_SAMPLE } from "@/lib/text-to-paper";
import type { Medium } from "@/lib/types";

export default function TextToPaperPage() {
  const [raw, setRaw] = useState("");
  const [title, setTitle] = useState("Text-to-Paper");
  const [classLabel, setClassLabel] = useState("9");
  const [subjectLabel, setSubjectLabel] = useState("Biology");
  const [institute, setInstitute] = useState("Miqyas Demo Academy");
  const [address, setAddress] = useState("Lahore, Pakistan");
  const [medium, setMedium] = useState<Medium>("dual_en_ur");
  const [setLabel, setSetLabel] = useState<PaperSetLabel>("A");
  const [view, setView] = useState<"paper" | "key">("paper");
  const [omr, setOmr] = useState(true);
  const [durationMinutes, setDurationMinutes] = useState("45");
  const [message, setMessage] = useState("");

  const parsed = useMemo(() => parseTextToPaper(raw), [raw]);
  const paper = useMemo(
    () =>
      paperFromTextToPaper({
        title,
        questions: parsed.questions,
        medium,
        institute,
        address,
        classLabel,
        subjectLabel,
        showOmrSheet: omr,
        durationMinutes: Number(durationMinutes) || 45,
      }),
    [title, parsed.questions, medium, institute, address, classLabel, subjectLabel, omr, durationMinutes],
  );
  const previewQuestions = useMemo(
    () => buildPaperSet(paper.questions ?? [], setLabel, paper.id),
    [paper.questions, paper.id, setLabel],
  );
  const mcqCount = parsed.counts.mcq;

  function exportBody() {
    return {
      title,
      curriculumId: "text-to-paper",
      subjectId: "text-to-paper",
      medium,
      layoutMode: "1-P",
      watermarkText: "MIQYAS PRO",
      showOmrSheet: omr && mcqCount > 0,
      questions: parsed.questions,
      headerJson: {
        institute,
        address,
        classLabel,
        subjectLabel,
      },
      setCount: 4,
      showQr: false,
      studioJson: { durationMinutes: Number(durationMinutes) || 45 },
    };
  }

  async function downloadPdf(mode: "paper" | "key") {
    if (!parsed.questions.length) {
      setMessage("Paste questions or load the sample text first.");
      return;
    }
    setMessage(mode === "key" ? "Preparing answer key PDF…" : "Preparing paper PDF…");
    const res = await fetch(`/api/builder/export/pdf?mode=${mode}&set=${setLabel}&omr=${omr && mode === "paper" && mcqCount ? "1" : "0"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exportBody()),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "PDF export failed"));
      return;
    }
    await downloadResponseFile(res, mode === "key" ? "answer-key.pdf" : "paper.pdf");
    setMessage(mode === "key" ? "Answer key PDF downloaded." : "Paper PDF downloaded.");
  }

  async function downloadDocx(mode: "paper" | "key") {
    if (!parsed.questions.length) {
      setMessage("Paste questions or load the sample text first.");
      return;
    }
    setMessage(mode === "key" ? "Preparing editable answer key…" : "Preparing editable Word paper…");
    const res = await fetch(`/api/builder/export/docx?mode=${mode}&set=${setLabel}&medium=${medium}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exportBody()),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Word export failed"));
      return;
    }
    await downloadResponseFile(res, mode === "key" ? "answer-key.docx" : "paper.docx");
    setMessage(mode === "key" ? "Editable answer key downloaded." : "Editable Word paper downloaded.");
  }

  async function downloadBundle() {
    if (!parsed.questions.length) {
      setMessage("Paste questions or load the sample text first.");
      return;
    }
    setMessage("Preparing Sets A–D bundle…");
    const res = await fetch(`/api/builder/export/bundle?omr=${omr && mcqCount ? "1" : "0"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exportBody()),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Bundle export failed"));
      return;
    }
    await downloadResponseFile(res, "text-to-paper-bundle.zip");
    setMessage("Full bundle downloaded: Sets A–D papers, answer keys, and summary.");
  }

  async function printPaper() {
    if (!parsed.questions.length) {
      setMessage("Paste questions or load the sample text first.");
      return;
    }
    const res = await fetch("/api/builder/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(exportBody()),
    });
    const data = await res.json().catch(() => ({ error: "Print preview failed" }));
    if (!res.ok) {
      setMessage(data.error ?? "Print preview failed");
      return;
    }
    const params = new URLSearchParams({
      mode: view,
      set: setLabel,
      omr: omr && view === "paper" && mcqCount ? "1" : "0",
    });
    window.open(`${data.printPath}?${params}`, "_blank");
  }

  return (
    <div className="min-w-0 space-y-4 overflow-x-hidden">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Zero-AI paper maker</p>
            <span className="th-aqua-pill px-2.5 py-0.5 text-xs">Paste text</span>
            <span className="th-pop-pill px-2.5 py-0.5 text-xs">Instant A4</span>
          </div>
          <h1 className="text-2xl font-bold text-[var(--th-text)]">Text-to-Paper</h1>
          <p className="text-sm text-[var(--th-text-2)]">
            Paste numbered MCQs with A–D options, plus optional short and long questions. Miqyas Pro formats the A4 paper without saving to the question bank.
          </p>
        </div>
        <Link href="/builder" className="btn-ghost px-4 py-2 text-sm">Open Paper Builder</Link>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="glass-panel space-y-3 p-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-emerald px-3 py-1.5 text-sm"
                onClick={() => {
                  setRaw(TEXT_TO_PAPER_SAMPLE);
                  setTitle("Class 9 Biology Chapter 2");
                  setMedium("dual_en_ur");
                  setMessage("Sample bilingual paper loaded.");
                }}
              >
                Load Sample Text
              </button>
              <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => { setRaw(""); setMessage(""); }}>
                Clear
              </button>
            </div>
            <textarea
              className="min-h-[22rem] w-full min-w-0 rounded-xl px-3 py-2 font-mono text-sm"
              placeholder="Paste MCQs, short questions, and long questions here…"
              value={raw}
              onChange={(e) => setRaw(e.target.value)}
            />
            <p className="text-sm text-[var(--th-text-2)]">
              Parsed {parsed.counts.mcq} MCQ · {parsed.counts.short} short · {parsed.counts.long} long
            </p>
            {parsed.warnings.slice(0, 4).map((warning) => (
              <p key={warning} className="text-xs text-[var(--th-pop-ink)]">{warning}</p>
            ))}
          </div>
          <div className="glass-panel grid gap-2 p-3">
            <label className="text-sm">Paper title
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">Class
                <input className="mt-1 w-full rounded-xl px-3 py-2" value={classLabel} onChange={(e) => setClassLabel(e.target.value)} />
              </label>
              <label className="text-sm">Subject
                <input className="mt-1 w-full rounded-xl px-3 py-2" value={subjectLabel} onChange={(e) => setSubjectLabel(e.target.value)} />
              </label>
            </div>
            <label className="text-sm">School name
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={institute} onChange={(e) => setInstitute(e.target.value)} />
            </label>
            <label className="text-sm">City / subtitle
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <label className="text-sm">Medium
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={medium} onChange={(e) => setMedium(e.target.value as Medium)}>
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="dual_en_ur">Dual EN + UR</option>
                <option value="ar">Arabic</option>
                <option value="dual_en_ar">Dual EN + AR</option>
              </select>
            </label>
            <label className="text-sm">Time (minutes)
              <input className="mt-1 w-full rounded-xl px-3 py-2" inputMode="numeric" value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value.replace(/[^\d]/g, ""))} />
            </label>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="glass-panel flex min-w-0 flex-wrap gap-2 p-3">
            {SET_LABELS.map((label) => (
              <button key={label} type="button" className={setLabel === label ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setSetLabel(label)}>
                Set {label}
              </button>
            ))}
            <button type="button" className={view === "paper" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setView("paper")}>
              Question Paper
            </button>
            <button type="button" className={view === "key" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setView("key")}>
              Answer Key
            </button>
            <label className={`flex items-center gap-2 rounded-full border border-[var(--th-border)] px-3 py-1.5 text-sm ${mcqCount ? "" : "opacity-50"}`}>
              <input type="checkbox" checked={omr && mcqCount > 0 && view === "paper"} disabled={!mcqCount || view === "key"} onChange={(e) => setOmr(e.target.checked)} />
              Include OMR Sheet
            </label>
            <button type="button" className="btn-primary px-3 py-1.5 text-sm" onClick={() => downloadPdf("paper")}>Download PDF</button>
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => downloadPdf("key")}>Download Answer Key PDF</button>
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => downloadDocx("paper")}>Editable Word (.docx)</button>
            <button type="button" className="btn-emerald px-3 py-1.5 text-sm" onClick={() => downloadBundle()}>Download Full Bundle (Sets A–D + Keys + OMR)</button>
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => printPaper()}>Print A4</button>
          </div>
          {message ? <p className="text-sm text-[var(--th-accent-2)]">{message}</p> : null}
          <div className="min-w-0 overflow-hidden rounded-[1.5rem] border border-[var(--th-border)] bg-[var(--th-surface)] p-3 shadow-[var(--glass-shadow)] sm:p-6">
            {parsed.questions.length ? (
              <ScaledPreview>
                <PaperPreview
                  instituteName={institute}
                  instituteAddress={address}
                  classLabel={classLabel}
                  subjectLabel={subjectLabel}
                  title={title}
                  subtitle={`${subjectLabel} · Text-to-Paper`}
                  medium={medium}
                  watermarkText="MIQYAS PRO"
                  showAnswerKey={false}
                  showOmrSheet={omr && view === "paper" && mcqCount > 0}
                  totalMarks={paper.totalMarks}
                  questions={previewQuestions}
                  setLabel={setLabel}
                  showAnswerKeySheet={view === "key"}
                  answerKeyOnly={view === "key"}
                  durationLabel={formatPaperDuration(durationMinutes)}
                />
              </ScaledPreview>
            ) : (
              <p className="p-6 text-sm text-[var(--th-text-2)]">Load the sample text or paste a paper to see the live A4 preview.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
