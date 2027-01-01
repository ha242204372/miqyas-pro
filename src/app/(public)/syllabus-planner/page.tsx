"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AcademicCatalogPicker, pickCatalogSelection } from "@/components/AcademicCatalogPicker";
import { ScaledPreview } from "@/components/ScaledPreview";
import { fetchAcademicCatalog } from "@/lib/academic-catalog";
import { formatDisplayDate } from "@/lib/academic-dates";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import {
  applyWeekEdits,
  planSyllabus,
  SYLLABUS_DRAFT_KEY,
  type SyllabusPlan,
  type SyllabusWeekStatus,
} from "@/lib/syllabus-planner";
import type { CatalogCurriculum } from "@/lib/types";

const STATUSES: SyllabusWeekStatus[] = ["Planned", "In Progress", "Completed"];

type Draft = {
  curriculumId: string;
  gradeId: string;
  subjectId: string;
  startDate: string;
  totalWeeks: number;
  weeklyLectures: number;
  school: string;
  edits: Record<number, { status?: SyllabusWeekStatus; title?: string }>;
};

const DEFAULT_DRAFT: Draft = {
  curriculumId: "",
  gradeId: "",
  subjectId: "",
  startDate: "2026-09-01",
  totalWeeks: 16,
  weeklyLectures: 5,
  school: "Miqyas Demo Academy",
  edits: {},
};

export default function SyllabusPlannerPage() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [draft, setDraft] = useState<Draft>(DEFAULT_DRAFT);
  const [hydrated, setHydrated] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetchAcademicCatalog()
      .then(setCatalog)
      .catch(() => setCatalog([]));
    try {
      const raw = window.localStorage.getItem(SYLLABUS_DRAFT_KEY);
      if (raw) setDraft({ ...DEFAULT_DRAFT, ...(JSON.parse(raw) as Draft) });
    } catch {
      /* ignore broken drafts */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(SYLLABUS_DRAFT_KEY, JSON.stringify(draft));
  }, [draft, hydrated]);

  const selected = pickCatalogSelection(catalog, draft.curriculumId, draft.gradeId, draft.subjectId);
  const chapters = useMemo(() => selected.subject?.chapters ?? [], [selected.subject]);
  const plan: SyllabusPlan = useMemo(
    () =>
      applyWeekEdits(
        planSyllabus({
          chapters: chapters.map((chapter) => ({
            id: chapter.id,
            nameEn: chapter.nameEn,
            nameUr: chapter.nameUr,
            sortOrder: chapter.sortOrder,
          })),
          startDate: draft.startDate,
          totalWeeks: draft.totalWeeks,
          weeklyLectures: draft.weeklyLectures,
        }),
        draft.edits,
      ),
    [chapters, draft.startDate, draft.totalWeeks, draft.weeklyLectures, draft.edits],
  );

  async function downloadPdf() {
    setMessage("Preparing syllabus PDF…");
    const res = await fetch("/api/academic/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "syllabus",
        plan,
        school: draft.school,
        classLabel: selected.grade?.nameEn ?? "Class",
        subject: selected.subject?.nameEn ?? "Subject",
      }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Could not download the syllabus PDF."));
      return;
    }
    await downloadResponseFile(res, "syllabus-plan.pdf");
    setMessage("Syllabus PDF downloaded.");
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Academic Suite</p>
        <h1 className="text-2xl font-bold">Syllabus Planner</h1>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          Distribute real catalog chapters across teaching weeks with chapter, quarter, half-book, and full-book tests.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/date-sheet" className="btn-ghost px-3 py-1.5 text-sm">
            Exam Date Sheet
          </Link>
          <Link href="/revision-planner" className="btn-ghost px-3 py-1.5 text-sm">
            Revision Planner
          </Link>
          <Link href="/resources" className="btn-ghost px-3 py-1.5 text-sm">
            Resources Hub
          </Link>
        </div>
      </div>

      <div className="no-print glass-panel space-y-3 p-4">
        <AcademicCatalogPicker
          catalog={catalog}
          curriculumId={draft.curriculumId}
          gradeId={draft.gradeId}
          subjectId={draft.subjectId}
          onChange={(next) => setDraft((prev) => ({ ...prev, ...next, edits: {} }))}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            <span className="mb-1 block font-medium">School</span>
            <input className="w-full rounded-xl px-3 py-2" value={draft.school} onChange={(e) => setDraft({ ...draft, school: e.target.value })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Start date</span>
            <input type="date" className="w-full rounded-xl px-3 py-2" value={draft.startDate} onChange={(e) => setDraft({ ...draft, startDate: e.target.value, edits: {} })} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Teaching weeks</span>
            <input
              type="number"
              min={12}
              max={36}
              className="w-full rounded-xl px-3 py-2"
              value={draft.totalWeeks}
              onChange={(e) => setDraft({ ...draft, totalWeeks: Number(e.target.value), edits: {} })}
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Weekly lectures</span>
            <input
              type="number"
              min={1}
              max={12}
              className="w-full rounded-xl px-3 py-2"
              value={draft.weeklyLectures}
              onChange={(e) => setDraft({ ...draft, weeklyLectures: Number(e.target.value) })}
            />
          </label>
        </div>
        <p className="text-xs text-[var(--th-text-2)]">
          {chapters.length} chapters from PostgreSQL · {plan.teachingWeeks} teaching weeks · {plan.testWeeks} test weeks. Draft saves in this browser.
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

      <div className="no-print glass-panel overflow-x-auto p-4">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead>
            <tr className="text-[var(--th-text-2)]">
              <th className="p-2">Week</th>
              <th className="p-2">Focus</th>
              <th className="p-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {plan.weeks.map((week) => (
              <tr key={week.week} className="border-t border-[var(--th-border)]">
                <td className="p-2 whitespace-nowrap">
                  {week.week}
                  <div className="text-xs text-[var(--th-text-2)]">{formatDisplayDate(week.startDate)}</div>
                </td>
                <td className="p-2">
                  <input
                    className="w-full rounded-lg px-2 py-1"
                    value={week.title}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        edits: { ...prev.edits, [week.week]: { ...prev.edits[week.week], title: e.target.value } },
                      }))
                    }
                  />
                  <p className="mt-1 text-xs text-[var(--th-text-2)]">{week.chapters.map((chapter) => chapter.nameEn).join(", ") || week.kind}</p>
                </td>
                <td className="p-2">
                  <select
                    className="rounded-lg px-2 py-1"
                    value={week.status}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        edits: { ...prev.edits, [week.week]: { ...prev.edits[week.week], status: e.target.value as SyllabusWeekStatus } },
                      }))
                    }
                  >
                    {STATUSES.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ScaledPreview>
        <section className="a4-sheet bg-white p-8 text-black">
          <h2 className="text-center text-xl font-black">{draft.school}</h2>
          <p className="text-center text-lg font-bold">SYLLABUS PLAN</p>
          <p className="text-center text-sm">
            {selected.grade?.nameEn} · {selected.subject?.nameEn} · {plan.totalWeeks} weeks
          </p>
          <table className="mt-4 w-full border-collapse text-xs">
            <thead>
              <tr>
                {["Week", "Start", "Focus", "Chapters", "Status"].map((header) => (
                  <th key={header} className="border border-black p-1.5 text-left">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.weeks.map((week) => (
                <tr key={week.week}>
                  <td className="border border-black p-1.5">{week.week}</td>
                  <td className="border border-black p-1.5">{formatDisplayDate(week.startDate)}</td>
                  <td className="border border-black p-1.5">{week.title}</td>
                  <td className="border border-black p-1.5">{week.chapters.map((chapter) => chapter.nameEn).join(", ") || "—"}</td>
                  <td className="border border-black p-1.5">{week.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </ScaledPreview>
    </div>
  );
}
