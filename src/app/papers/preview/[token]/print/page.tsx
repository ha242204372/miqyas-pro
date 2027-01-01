"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { PaperPreview } from "@/components/PaperPreview";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";
import { buildPaperSet, type PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export default function PreviewPrintPage() {
  const params = useParams<{ token: string }>();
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
    fetch(`/api/public/preview/${params.token}`)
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
  }, [params.token]);

  const questions = useMemo(() => {
    if (!paper) return [];
    return buildPaperSet(paper.questions ?? [], activeSet, paper.id);
  }, [paper, activeSet]);

  if (error) return <p className="p-8 text-rose-700">{error}</p>;
  if (!paper) return <p className="p-8">Preparing print view…</p>;

  const keyOnly = mode === "key";
  const paperOnly = mode === "paper";

  return (
    <div className="print-root py-6" data-paper-ready="true">
      <PaperPreview
        instituteName={paper.headerJson?.institute || branding.nameEn || "Miqyas Demo Academy"}
        instituteAddress={paper.headerJson?.address || branding.address}
        logoData={paper.headerJson?.logoData || branding.logoData}
        classLabel={paper.headerJson?.classLabel || (paper.title.match(/Class\s+(\d+)/i)?.[1] ?? "")}
        subjectLabel={paper.headerJson?.subjectLabel || paper.subjectName}
        title={paper.title}
        subtitle={`${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""}`}
        medium={paper.medium}
        layoutMode={paper.layoutMode}
        watermarkText={branding.watermarkText || paper.watermarkText}
        showAnswerKey={paperOnly ? false : paper.showAnswerKey}
        showOmrSheet={keyOnly ? false : includeOmr && paper.showOmrSheet}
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
        freeWatermark={paper.headerJson?.freeWatermark === "1"}
      />
    </div>
  );
}
