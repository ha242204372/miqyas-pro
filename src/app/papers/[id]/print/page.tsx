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

  useEffect(() => {
    fetch(`/api/public/papers/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Unable to load paper");
        setPaper(data.paper);
      })
      .catch((e) => setError(e.message));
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
            className={activeSet === label ? "btn-primary px-3 py-1 text-sm" : "btn-ghost px-3 py-1 text-sm"}
          >
            Set {label}
          </button>
        ))}
        <button type="button" onClick={() => window.print()} className="btn-primary px-4 py-2 text-sm">
          Print / Save PDF
        </button>
      </div>
      <PaperPreview
        instituteName={paper.headerJson?.institute ?? "Miqyas Demo Academy"}
        title={paper.title}
        subtitle={`${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""}`}
        medium={paper.medium}
        layoutMode={paper.layoutMode}
        watermarkText={paper.watermarkText}
        showAnswerKey={paper.showAnswerKey}
        showOmrSheet={paper.showOmrSheet}
        totalMarks={paper.totalMarks}
        questions={questions}
        setLabel={activeSet}
        qrValue={paper.showQr === false ? undefined : `${window.location.origin}/practice`}
        orPairing={paper.orPairing}
        answerSpace={paper.answerSpace}
        twoUp={paper.twoUp}
        showRubric={paper.showRubric}
        showAnswerKeySheet
      />
    </div>
  );
}
