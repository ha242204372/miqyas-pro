"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PaperPreview } from "@/components/PaperPreview";
import type { PaperDTO } from "@/lib/types";

export default function PrintPaperPage() {
  const params = useParams<{ id: string }>();
  const [paper, setPaper] = useState<PaperDTO | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/papers/${params.id}`)
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Unable to load paper");
        setPaper(data.paper);
      })
      .catch((e) => setError(e.message));
  }, [params.id]);

  if (error) return <p className="p-8 text-rose-700">{error}</p>;
  if (!paper) return <p className="p-8">Preparing print view…</p>;

  return (
    <div className="min-h-screen bg-slate-100 py-6">
      <div className="no-print mx-auto mb-4 flex max-w-4xl justify-end gap-2 px-4">
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Print / Save PDF
        </button>
      </div>
      <PaperPreview
        instituteName={paper.headerJson?.institute ?? "Miqyas Pro"}
        title={paper.title}
        subtitle={`${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""}`}
        medium={paper.medium}
        layoutMode={paper.layoutMode}
        watermarkText={paper.watermarkText}
        showAnswerKey={paper.showAnswerKey}
        showOmrSheet={paper.showOmrSheet}
        totalMarks={paper.totalMarks}
        questions={paper.questions ?? []}
      />
    </div>
  );
}
