"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { PaperPreview } from "@/components/PaperPreview";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export default function PrintPaperPage() {
  const params = useParams<{ id: string }>();
  const [paper, setPaper] = useState<PaperDTO | null>(null);
  const [error, setError] = useState("");
  const [activeSet, setActiveSet] = useState<PaperSetLabel>("A");
  const [branding, setBranding] = useState<{ nameEn?: string; address?: string | null; logoData?: string | null; watermarkText?: string | null }>({});

  useEffect(() => {
    fetch(`/api/public/papers/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Unable to load paper");
        setPaper(data.paper);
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

  return (
    <div className="print-root py-6">
      <div className="no-print mx-auto mb-4 flex max-w-4xl flex-wrap justify-end gap-2 px-4">
        {SET_LABELS.slice(0, setCount).map((label) => (
          <button
            key={label}
            type="button"
            onClick={() => setActiveSet(label)}
            className={activeSet === label ? "rounded-full bg-indigo-700 px-3 py-1 text-sm font-semibold text-white" : "rounded-full border border-slate-400 bg-white px-3 py-1 text-sm font-semibold text-slate-800"}
          >
            Set {label}
          </button>
        ))}
        <button type="button" onClick={() => window.print()} className="btn-primary px-4 py-2 text-sm">
          Print / Save PDF
        </button>
      </div>
      <PaperPreview
        instituteName={branding.nameEn || paper.headerJson?.institute || "Miqyas Demo Academy"}
        instituteAddress={branding.address}
        logoData={branding.logoData}
        classLabel={(paper.title.match(/Class\s+(\d+)/i)?.[1] ?? "")}
        subjectLabel={paper.subjectName}
        title={paper.title}
        subtitle={`${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""}`}
        medium={paper.medium}
        layoutMode={paper.layoutMode}
        watermarkText={branding.watermarkText || paper.watermarkText}
        showAnswerKey={paper.showAnswerKey}
        showOmrSheet={paper.showOmrSheet}
        totalMarks={paper.totalMarks}
        questions={questions}
        setLabel={(paper.setCount ?? 1) > 1 ? activeSet : undefined}
        qrValue={paper.showQr === false ? undefined : `${window.location.origin}/practice`}
        orPairing={paper.orPairing}
        answerSpace={paper.answerSpace}
        twoUp={paper.twoUp}
        showRubric={paper.showRubric}
        showAnswerKeySheet
        durationLabel="45 Min"
      />
    </div>
  );
}
