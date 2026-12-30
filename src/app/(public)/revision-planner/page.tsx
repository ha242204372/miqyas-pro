"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AcademicCatalogPicker, pickCatalogSelection } from "@/components/AcademicCatalogPicker";
import { ScaledPreview } from "@/components/ScaledPreview";
import { fetchAcademicCatalog } from "@/lib/academic-catalog";
import { daysBetweenIso, formatDisplayDate, localTodayIso } from "@/lib/academic-dates";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import { classSlugFor } from "@/lib/ready-href";
import { planRevision, REVISION_DRAFT_KEY, type RevisionPlan } from "@/lib/revision-planner";
import type { CatalogCurriculum } from "@/lib/types";

export default function RevisionPlannerPage() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examDate, setExamDate] = useState("2027-03-15");
  const [daysUntilExam, setDaysUntilExam] = useState(21);
  const [dailyHours, setDailyHours] = useState(3);
  const [today, setToday] = useState("2027-02-22");
  const [school, setSchool] = useState("Miqyas Demo Academy");
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetchAcademicCatalog()
      .then(setCatalog)
      .catch(() => setCatalog([]));
    const liveToday = localTodayIso();
    setToday(liveToday);
    setDaysUntilExam(Math.max(1, daysBetweenIso(liveToday, "2027-03-15") || 21));
    try {
      const raw = window.localStorage.getItem(REVISION_DRAFT_KEY);
      if (raw) setDone(JSON.parse(raw) as Record<string, boolean>);
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(REVISION_DRAFT_KEY, JSON.stringify(done));
  }, [done, hydrated]);

  const selected = pickCatalogSelection(catalog, curriculumId, gradeId, subjectId);
  const chapters = useMemo(() => selected.subject?.chapters ?? [], [selected.subject]);

  useEffect(() => {
    if (!chapters.length) return;
    setSelectedChapterIds((prev) => (prev.length ? prev.filter((id) => chapters.some((chapter) => chapter.id === id)) : chapters.map((chapter) => chapter.id)));
  }, [chapters]);

  const plan: RevisionPlan = useMemo(
    () =>
      planRevision({
        chapters: chapters
          .filter((chapter) => selectedChapterIds.includes(chapter.id))
          .map((chapter) => ({
            id: chapter.id,
            nameEn: chapter.nameEn,
            nameUr: chapter.nameUr,
            sortOrder: chapter.sortOrder,
          })),
        examDate,
        today,
        daysUntilExam,
        dailyHours,
        boardSlug: selected.curriculum?.slug ?? "ptb",
        gradeSlug: selected.grade?.slug ?? "9",
        subjectSlug: selected.subject?.slug ?? "biology",
      }),
    [chapters, selectedChapterIds, examDate, today, daysUntilExam, dailyHours, selected.curriculum?.slug, selected.grade?.slug, selected.subject?.slug],
  );

  async function downloadPdf() {
    setMessage("Preparing revision PDF…");
    const res = await fetch("/api/academic/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "revision",
        plan,
        school,
        classLabel: selected.grade?.nameEn ?? "Class",
        subject: selected.subject?.nameEn ?? "Subject",
      }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Could not download the revision PDF."));
      return;
    }
    await downloadResponseFile(res, "revision-schedule.pdf");
    setMessage("Revision PDF downloaded.");
  }

  const subjectHref = `/ready-papers/${selected.curriculum?.slug ?? "ptb"}/${classSlugFor(selected.grade?.slug ?? "9")}/${selected.subject?.slug ?? "biology"}`;

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Academic Suite</p>
        <h1 className="text-2xl font-bold">Revision Planner</h1>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          Exam countdown with three deterministic phases and quick links to ready papers and practice.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href={subjectHref} className="btn-ghost px-3 py-1.5 text-sm">
            Ready Papers
          </Link>
          <Link href="/practice" className="btn-ghost px-3 py-1.5 text-sm">
            Practice
          </Link>
          <Link href="/resources" className="btn-ghost px-3 py-1.5 text-sm">
            Resources Hub
          </Link>
        </div>
      </div>

      <div className="no-print glass-panel space-y-3 p-4">
        <AcademicCatalogPicker
          catalog={catalog}
          curriculumId={curriculumId}
          gradeId={gradeId}
          subjectId={subjectId}
          onChange={(next) => {
            setCurriculumId(next.curriculumId);
            setGradeId(next.gradeId);
            setSubjectId(next.subjectId);
            setSelectedChapterIds([]);
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block font-medium">School</span>
            <input className="w-full rounded-xl px-3 py-2" value={school} onChange={(e) => setSchool(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Target exam date</span>
            <input
              type="date"
              className="w-full rounded-xl px-3 py-2"
              value={examDate}
              onChange={(e) => {
                const next = e.target.value;
                setExamDate(next);
                setDaysUntilExam(Math.max(1, daysBetweenIso(today, next) || 1));
              }}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Days until exam</span>
            <input
              type="number"
              min={1}
              max={180}
              className="w-full rounded-xl px-3 py-2"
              value={daysUntilExam}
              onChange={(e) => setDaysUntilExam(Number(e.target.value))}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Daily study hours</span>
            <input
              type="number"
              min={1}
              max={8}
              className="w-full rounded-xl px-3 py-2"
              value={dailyHours}
              onChange={(e) => setDailyHours(Number(e.target.value))}
            />
          </label>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Chapters to cover</p>
          <div className="flex flex-wrap gap-2">
            {chapters.map((chapter) => {
              const checked = selectedChapterIds.includes(chapter.id);
              return (
                <label key={chapter.id} className="btn-ghost px-2 py-1 text-xs">
                  <input
                    type="checkbox"
                    className="me-1"
                    checked={checked}
                    onChange={() =>
                      setSelectedChapterIds((prev) => (checked ? prev.filter((id) => id !== chapter.id) : [...prev, chapter.id]))
                    }
                  />
                  {chapter.nameEn}
                </label>
              );
            })}
          </div>
        </div>
        <p className="text-sm">
          {plan.daysUntilExam} days · Phase 1 {plan.phaseDays.phase1} · Phase 2 {plan.phaseDays.phase2} · Phase 3 {plan.phaseDays.phase3}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>
            Print A4
          </button>
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={downloadPdf}>
            Download PDF
          </button>
        </div>
        {message ? <p className="text-sm">{message}</p> : null}
      </div>

      <div className="no-print space-y-2">
        {plan.days.map((day) => (
          <div key={day.id} className="glass-panel flex flex-wrap items-start justify-between gap-3 p-3">
            <label className="flex min-w-0 flex-1 items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={Boolean(done[day.id])}
                onChange={() => setDone((prev) => ({ ...prev, [day.id]: !prev[day.id] }))}
              />
              <span>
                <span className="font-semibold">
                  Day {day.day} · {formatDisplayDate(day.date)}
                </span>
                <span className="mt-0.5 block text-[var(--th-text-2)]">{day.phaseTitle}</span>
                <span className="block">{day.focus}</span>
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <Link href={day.readyPaperHref} className="btn-ghost px-2 py-1 text-xs">
                Ready paper
              </Link>
              <Link href={day.practiceHref} className="btn-ghost px-2 py-1 text-xs">
                Practice
              </Link>
            </div>
          </div>
        ))}
      </div>

      <ScaledPreview>
        <section className="a4-sheet bg-white p-8 text-black">
          <h2 className="text-center text-xl font-black">{school}</h2>
          <p className="text-center text-lg font-bold">REVISION SCHEDULE</p>
          <p className="text-center text-sm">
            {selected.grade?.nameEn} · {selected.subject?.nameEn} · Exam {formatDisplayDate(plan.examDate)} · {plan.daysUntilExam} days
          </p>
          <table className="mt-4 w-full border-collapse text-xs">
            <thead>
              <tr>
                {["Day", "Date", "Phase", "Focus", "Hours"].map((header) => (
                  <th key={header} className="border border-black p-1.5 text-left">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.days.map((day) => (
                <tr key={day.id}>
                  <td className="border border-black p-1.5">{day.day}</td>
                  <td className="border border-black p-1.5">{formatDisplayDate(day.date)}</td>
                  <td className="border border-black p-1.5">{day.phaseTitle}</td>
                  <td className="border border-black p-1.5">{day.focus}</td>
                  <td className="border border-black p-1.5">{day.hours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </ScaledPreview>
    </div>
  );
}
