"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { PaperPreview } from "@/components/PaperPreview";
import { buildPaperSet, type PaperSetLabel } from "@/lib/paper-sets";
import type { Medium, PaperDTO } from "@/lib/types";

function ReadyPaperPrintInner() {
  const params = useParams<{ board: string; classSlug: string; subjectSlug: string; paperSlug: string }>();
  const search = useSearchParams();
  const [paper, setPaper] = useState<PaperDTO | null>(null);
  const [brand, setBrand] = useState({ institute: "Miqyas Demo Academy", address: "Lahore, Pakistan", logoData: null as string | null });
  const medium = (search.get("medium") as Medium) || "dual_en_ur";
  const keyOnly = search.get("mode") === "key";
  const omr = search.get("omr") !== "0";
  const requestedSet = search.get("set");
  const setLabel: PaperSetLabel = requestedSet === "B" || requestedSet === "C" || requestedSet === "D" ? requestedSet : "A";
  const questions = useMemo(() => buildPaperSet(paper?.questions ?? [], setLabel, paper?.id ?? "ready"), [paper, setLabel]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("miqyas-ready-brand");
      if (raw) setBrand(JSON.parse(raw));
    } catch {
      setBrand({ institute: "Miqyas Demo Academy", address: "Lahore, Pakistan", logoData: null });
    }
    const query = new URLSearchParams({
      board: params.board,
      class: params.classSlug,
      subject: params.subjectSlug,
      paper: params.paperSlug,
      medium,
    });
    fetch(`/api/public/ready-papers/paper?${query}`)
      .then((r) => r.json())
      .then((data) => setPaper(data.paper ?? null));
  }, [params.board, params.classSlug, params.subjectSlug, params.paperSlug, medium]);

  if (!paper) return <p className="p-8">Preparing print view…</p>;
  const mcqCount = paper.questions?.filter((question) => question.questionType === "mcq").length ?? 0;

  return (
    <div className="print-root py-6" data-paper-ready="true">
      <div className="no-print mx-auto mb-4 flex max-w-4xl justify-end px-4">
        <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>Print A4</button>
      </div>
      <PaperPreview
        instituteName={brand.institute}
        instituteAddress={brand.address}
        logoData={brand.logoData}
        classLabel={paper.headerJson?.classLabel}
        subjectLabel={paper.headerJson?.subjectLabel}
        title={paper.title}
        medium={medium}
        watermarkText={paper.watermarkText}
        showAnswerKey={false}
        showOmrSheet={omr && !keyOnly && mcqCount > 0}
        totalMarks={paper.totalMarks}
        questions={questions}
        setLabel={setLabel}
        showAnswerKeySheet={keyOnly}
        answerKeyOnly={keyOnly}
        durationLabel={paper.studioJson?.durationMinutes ? `${paper.studioJson.durationMinutes} min` : "—"}
      />
    </div>
  );
}

export default function ReadyPaperPrintPage() {
  return (
    <Suspense fallback={<p className="p-8">Preparing print view…</p>}>
      <ReadyPaperPrintInner />
    </Suspense>
  );
}
