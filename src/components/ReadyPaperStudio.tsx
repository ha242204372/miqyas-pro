"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PaperPreview } from "@/components/PaperPreview";
import { ScaledPreview } from "@/components/ScaledPreview";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import { buildEsheetHref } from "@/lib/esheet-query";
import { validateLogoDataUrl } from "@/lib/logo-data";
import type { Medium, PaperDTO } from "@/lib/types";
import type { ReadyPaperSummary, ReadySubjectRef } from "@/lib/ready-papers";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";

const BRAND_KEY = "miqyas-ready-brand";

type Brand = { institute: string; address: string; logoData: string | null };

function readBrand(): Brand {
  try {
    const raw = localStorage.getItem(BRAND_KEY);
    if (!raw) return { institute: "Miqyas Demo Academy", address: "Lahore, Pakistan", logoData: null };
    const parsed = JSON.parse(raw) as Brand;
    return {
      institute: parsed.institute || "Miqyas Demo Academy",
      address: parsed.address || "Lahore, Pakistan",
      logoData: parsed.logoData || null,
    };
  } catch {
    return { institute: "Miqyas Demo Academy", address: "Lahore, Pakistan", logoData: null };
  }
}

export function ReadyPaperStudio({
  paper,
  summary,
  subject,
  related,
}: {
  paper: PaperDTO;
  summary: ReadyPaperSummary;
  subject: ReadySubjectRef;
  related: ReadyPaperSummary[];
}) {
  const [medium, setMedium] = useState<Medium>("dual_en_ur");
  const [setLabel, setSetLabel] = useState<PaperSetLabel>("A");
  const [view, setView] = useState<"paper" | "key">("paper");
  const [omr, setOmr] = useState(paper.questions?.some((question) => question.questionType === "mcq") ?? false);
  const [brandOpen, setBrandOpen] = useState(false);
  const [brand, setBrand] = useState<Brand>({ institute: "Miqyas Demo Academy", address: "Lahore, Pakistan", logoData: null });
  const [message, setMessage] = useState("");
  const mcqCount = paper.questions?.filter((question) => question.questionType === "mcq").length ?? 0;

  useEffect(() => {
    setBrand(readBrand());
  }, []);

  function saveBrand(next: Brand) {
    setBrand(next);
    localStorage.setItem(BRAND_KEY, JSON.stringify(next));
  }

  const chapterLine = useMemo(
    () => summary.chapters.map((chapter) => `Ch. ${chapter.number} ${chapter.name}`).join(" · "),
    [summary.chapters],
  );
  const setQuestions = useMemo(
    () => buildPaperSet(paper.questions ?? [], setLabel, paper.id),
    [paper.questions, paper.id, setLabel],
  );

  async function download(mode: "paper" | "key") {
    setMessage(mode === "key" ? "Preparing answer key PDF…" : "Preparing paper PDF…");
    const res = await fetch("/api/public/ready-papers/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        board: subject.curriculumSlug,
        classSlug: subject.classSlug,
        subjectSlug: subject.subjectSlug,
        paperSlug: summary.slug,
        mode,
        medium,
        set: setLabel,
        omr: omr && mode === "paper",
        institute: brand.institute,
        address: brand.address,
        logoData: brand.logoData,
      }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "PDF export failed"));
      return;
    }
    await downloadResponseFile(res, `${summary.slug}${mode === "key" ? "-answer-key" : ""}.pdf`);
    setMessage(mode === "key" ? "Answer key PDF downloaded." : "Paper PDF downloaded.");
  }

  async function downloadDocx(mode: "paper" | "key") {
    setMessage(mode === "key" ? "Preparing editable answer key…" : "Preparing editable Word paper…");
    const res = await fetch("/api/public/ready-papers/docx", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        board: subject.curriculumSlug,
        classSlug: subject.classSlug,
        subjectSlug: subject.subjectSlug,
        paperSlug: summary.slug,
        mode,
        medium,
        set: setLabel,
        institute: brand.institute,
        address: brand.address,
        logoData: brand.logoData,
      }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Word export failed"));
      return;
    }
    await downloadResponseFile(res, `${summary.slug}${mode === "key" ? "-answer-key" : ""}.docx`);
    setMessage(mode === "key" ? "Editable answer key downloaded." : "Editable Word paper downloaded.");
  }

  async function downloadBundle() {
    setMessage("Preparing Sets A–D bundle…");
    const res = await fetch("/api/public/ready-papers/bundle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        board: subject.curriculumSlug,
        classSlug: subject.classSlug,
        subjectSlug: subject.subjectSlug,
        paperSlug: summary.slug,
        medium,
        omr,
        institute: brand.institute,
        address: brand.address,
        logoData: brand.logoData,
      }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Bundle export failed"));
      return;
    }
    await downloadResponseFile(res, `${summary.slug}-bundle.zip`);
    setMessage("Full bundle downloaded: Sets A–D papers, answer keys, and summary.");
  }

  function printPaper() {
    const params = new URLSearchParams({
      mode: view,
      medium,
      set: setLabel,
      omr: omr && view === "paper" ? "1" : "0",
    });
    window.open(`${summary.href}/print?${params}`, "_blank");
  }

  const studioHref = `/builder?readyBoard=${subject.curriculumSlug}&readyClass=${subject.classSlug}&readySubject=${subject.subjectSlug}&readyPaper=${summary.slug}`;
  const esheetHref = buildEsheetHref({
    mcq: summary.counts.mcq,
    short: summary.counts.short,
    long: summary.counts.long,
    subject: subject.subjectName,
    klass: subject.gradeName,
    title: summary.title,
  });

  async function launchTimedMock() {
    setMessage("Creating timed mock…");
    const res = await fetch("/api/public/ready-papers/mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        board: subject.curriculumSlug,
        classSlug: subject.classSlug,
        subjectSlug: subject.subjectSlug,
        paperSlug: summary.slug,
        medium,
      }),
    });
    const data = await res.json().catch(() => ({ error: "Could not create mock" }));
    if (!res.ok) {
      setMessage(data.error ?? "Could not create mock");
      return;
    }
    window.location.href = data.sharePath ?? data.mockPath;
  }

  return (
    <div className="space-y-4">
      <div className="glass-panel space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {SET_LABELS.map((label) => (
            <button key={label} type="button" className={setLabel === label ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setSetLabel(label)}>
              Set {label}
            </button>
          ))}
          {(["en", "ur", "dual_en_ur"] as Medium[]).map((value) => (
            <button key={value} type="button" className={medium === value ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setMedium(value)}>
              {value === "en" ? "English" : value === "ur" ? "Urdu" : "Dual EN + UR"}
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
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary px-3 py-1.5 text-sm" onClick={() => download("paper")}>Download PDF</button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => download("key")}>Download Answer Key PDF</button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => downloadDocx("paper")}>Editable Word (.docx)</button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => downloadDocx("key")}>Answer Key Word (.docx)</button>
          <button type="button" className="btn-emerald px-3 py-1.5 text-sm" onClick={() => downloadBundle()}>Download Full Bundle (Sets A–D + Keys + OMR)</button>
          <WhatsAppShareButton
            share={{
              title: summary.title,
              classLabel: subject.gradeName,
              subject: subject.subjectName,
              marks: summary.marks,
              url: summary.href,
              mockUrl: summary.href,
            }}
          />
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={printPaper}>Print A4</button>
          <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setBrandOpen((open) => !open)}>School name & logo</button>
          <Link href={studioHref} className="btn-ghost px-3 py-1.5 text-sm">Open in Paper Studio</Link>
          <Link href={esheetHref} className="btn-ghost px-3 py-1.5 text-sm">E-Sheet for this paper</Link>
          <button type="button" className="btn-emerald px-3 py-1.5 text-sm" onClick={() => launchTimedMock()}>Take Timed Mock</button>
        </div>
        {brandOpen ? (
          <div className="grid gap-2 md:grid-cols-3">
            <label className="text-sm">School name
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={brand.institute} onChange={(e) => saveBrand({ ...brand, institute: e.target.value })} />
            </label>
            <label className="text-sm">City / subtitle
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={brand.address} onChange={(e) => saveBrand({ ...brand, address: e.target.value })} />
            </label>
            <label className="text-sm">Logo
              <input
                className="mt-1 w-full text-sm"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const parsed = validateLogoDataUrl(String(reader.result));
                    if (!parsed.ok) {
                      setMessage(parsed.error);
                      return;
                    }
                    saveBrand({ ...brand, logoData: parsed.dataUrl });
                    setMessage("School logo saved for downloads.");
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>
        ) : null}
        {message ? <p className="text-sm text-[var(--th-accent-2)]">{message}</p> : null}
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="glass-panel p-3 text-sm"><p className="text-xs uppercase text-[var(--th-accent)]">Marks</p><p className="text-xl font-semibold">{summary.marks}</p></div>
        <div className="glass-panel p-3 text-sm"><p className="text-xs uppercase text-[var(--th-accent)]">Time</p><p className="text-xl font-semibold">{summary.durationMinutes} min</p></div>
        <div className="glass-panel p-3 text-sm"><p className="text-xs uppercase text-[var(--th-accent)]">Questions</p><p className="text-xl font-semibold">{summary.questionCount}</p></div>
        <div className="glass-panel p-3 text-sm"><p className="text-xs uppercase text-[var(--th-accent)]">Chapters</p><p className="text-sm leading-snug">{chapterLine}</p></div>
      </div>

      <div className="rounded-[1.5rem] border border-[var(--th-border)] bg-[var(--th-surface)] p-3 shadow-[var(--glass-shadow)] sm:p-6">
        <ScaledPreview>
          <PaperPreview
            instituteName={brand.institute}
            instituteAddress={brand.address}
            logoData={brand.logoData}
            classLabel={subject.gradeName.replace(/^Class\s+/i, "")}
            subjectLabel={subject.subjectName}
            title={summary.title}
            subtitle={`${subject.boardLabel} ${subject.subjectName}`}
            medium={medium}
            watermarkText="MIQYAS PRO"
            showAnswerKey={false}
            showOmrSheet={omr && view === "paper" && mcqCount > 0}
            totalMarks={summary.marks}
            questions={setQuestions}
            setLabel={setLabel}
            showAnswerKeySheet={view === "key"}
            answerKeyOnly={view === "key"}
            durationLabel={`${summary.durationMinutes} min`}
          />
        </ScaledPreview>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[var(--th-text)]">More {subject.subjectName} papers</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {related.map((item) => (
            <Link key={item.slug} href={item.href} className="glass-panel block p-4 hover:border-[var(--th-accent)]">
              <p className="text-xs uppercase tracking-wide text-[var(--th-accent-2)]">{item.category}</p>
              <p className="font-semibold text-[var(--th-text)]">{item.title}</p>
              <p className="text-sm text-[var(--th-text-2)]">{item.marks} marks · {item.questionCount} questions</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
