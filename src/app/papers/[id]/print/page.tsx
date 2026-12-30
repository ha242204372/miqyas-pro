"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { PaperPreview } from "@/components/PaperPreview";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

async function downloadPdf(paperId: string, mode: "paper" | "key", setLabel: PaperSetLabel, includeOmr: boolean, onError: (message: string) => void) {
  const res = await fetch(`/api/papers/${paperId}/export/pdf?mode=${mode}&set=${setLabel}&omr=${includeOmr ? "1" : "0"}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: "PDF export failed" }));
    onError(data.error ?? "PDF export failed");
    return;
  }
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  link.href = href;
  link.download = match?.[1] ?? (mode === "key" ? "answer-key.pdf" : "paper.pdf");
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

export default function PrintPaperPage() {
  const params = useParams<{ id: string }>();
  const [paper, setPaper] = useState<PaperDTO | null>(null);
  const [error, setError] = useState("");
  const [activeSet, setActiveSet] = useState<PaperSetLabel>("A");
  const [mode, setMode] = useState<"paper" | "key" | null>(null);
  const [includeOmr, setIncludeOmr] = useState(true);
  const [branding, setBranding] = useState<{ nameEn?: string; address?: string | null; logoData?: string | null; watermarkText?: string | null }>({});

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const requested = query.get("mode");
    if (requested === "paper" || requested === "key") setMode(requested);
    const omr = query.get("omr");
    if (omr === "0" || omr === "1") setIncludeOmr(omr === "1");
    const set = query.get("set");
    if (set === "A" || set === "B" || set === "C" || set === "D") setActiveSet(set);
    fetch(`/api/public/papers/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Unable to load paper");
        setPaper(data.paper);
        if (new URLSearchParams(window.location.search).get("omr") === null) setIncludeOmr(Boolean(data.paper.showOmrSheet));
      })
      .catch((e) => setError(e.message));
    fetch("/api/public/branding")
      .then((r) => r.json())
      .then((d) => setBranding(d.branding ?? {}))
      .catch(() => undefined);
  }, [params.id]);

  const questions = useMemo(() => {
    if (!paper) return [];
    return buildPaperSet(paper.questions ?? [], activeSet, paper.id);
  }, [paper, activeSet]);

  if (error) return <p className="p-8 text-rose-700">{error}</p>;
  if (!paper) return <p className="p-8">Preparing print view…</p>;

  const setCount = paper.setCount ?? 1;
  const keyOnly = mode === "key";
  const paperOnly = mode === "paper";
  const mcqCount = questions.filter((q) => q.questionType === "mcq").length;
  const omrOn = includeOmr && mcqCount > 0 && !keyOnly;

  return (
    <div className="print-root py-6" data-paper-ready="true">
      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap justify-end gap-2 px-4">
        {SET_LABELS.slice(0, setCount).map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => setActiveSet(label)}
            className={activeSet === label ? "rounded-full bg-[var(--th-accent)] px-3 py-1 text-sm font-semibold text-white" : "rounded-full border border-slate-400 bg-white px-3 py-1 text-sm font-semibold text-slate-800"}
          >
            Set {label}
          </button>
        ))}
        <label className={`flex items-center gap-2 rounded-full border border-slate-400 bg-white px-3 py-2 text-sm font-semibold text-slate-800 ${mcqCount ? "" : "opacity-50"}`}>
          <input
            type="checkbox"
            checked={omrOn}
            disabled={!mcqCount || keyOnly}
            onChange={(e) => setIncludeOmr(e.target.checked)}
          />
          Include OMR Sheet
        </label>
        <button
          type="button"
          className="rounded-full bg-[var(--th-accent)] px-4 py-2 text-sm font-semibold text-white"
          onClick={() => downloadPdf(paper.id, "paper", activeSet, omrOn, setError)}
        >
          Download Paper PDF
        </button>
        <button
          type="button"
          className="rounded-full border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-800"
          onClick={() => downloadPdf(paper.id, "key", activeSet, false, setError)}
        >
          Download Answer Key PDF
        </button>
        <button type="button" onClick={() => window.print()} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          Print A4
        </button>
      </div>
      <PaperPreview
        instituteName={branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy"}
        instituteAddress={branding.address}
        logoData={branding.logoData}
        classLabel={paper.headerJson?.classLabel || (paper.title.match(/Class\s+(\d+)/i)?.[1] ?? "")}
        subjectLabel={paper.headerJson?.subjectLabel || paper.subjectName}
        title={paper.title}
        subtitle={`${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""}`}
        medium={paper.medium}
        layoutMode={paper.layoutMode}
        watermarkText={branding.watermarkText || paper.watermarkText}
        showAnswerKey={paperOnly ? false : paper.showAnswerKey}
        showOmrSheet={omrOn}
        totalMarks={paper.totalMarks}
        questions={questions}
        setLabel={(paper.setCount ?? 1) > 1 ? activeSet : undefined}
        qrValue={paper.showQr === false ? undefined : `${window.location.origin}/practice`}
        orPairing={paper.orPairing}
        answerSpace={paper.answerSpace}
        twoUp={paper.twoUp}
        showAnswerKeySheet={!paperOnly}
        answerKeyOnly={keyOnly}
        durationLabel={formatPaperDuration(paperDurationMinutes(paper.studioJson))}
      />
    </div>
  );
}
