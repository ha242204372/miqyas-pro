"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AcademicCatalogPicker, pickCatalogSelection } from "@/components/AcademicCatalogPicker";
import { ScaledPreview } from "@/components/ScaledPreview";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import { fetchAcademicCatalog } from "@/lib/academic-catalog";
import {
  DATE_SHEET_INSTRUCTIONS_EN,
  DATE_SHEET_INSTRUCTIONS_UR,
  defaultDateSheetRows,
  prepareDateSheetRows,
  validateDateSheet,
  type DateSheetMedium,
  type DateSheetRow,
  type DateSheetShift,
} from "@/lib/date-sheet";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import type { CatalogCurriculum } from "@/lib/types";

export default function DateSheetPage() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [examTitle, setExamTitle] = useState("Mid-Term Examination 2026");
  const [schoolName, setSchoolName] = useState("Miqyas Demo Academy");
  const [city, setCity] = useState("Lahore");
  const [shift, setShift] = useState<DateSheetShift>("Morning");
  const [medium, setMedium] = useState<DateSheetMedium>("dual");
  const [rows, setRows] = useState<DateSheetRow[]>(() => defaultDateSheetRows());
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetchAcademicCatalog()
      .then((items) => {
        setCatalog(items);
        const selected = pickCatalogSelection(items, "", "", "");
        const names = selected.grade?.subjects.map((subject) => subject.nameEn) ?? [];
        if (names.length) setRows(defaultDateSheetRows(names));
      })
      .catch(() => setCatalog([]));
  }, []);

  const selected = pickCatalogSelection(catalog, curriculumId, gradeId, subjectId);
  const sheet = useMemo(
    () => ({
      board: selected.curriculum?.nameEn ?? "Punjab Textbook Board",
      classLabel: selected.grade?.nameEn ?? "Class 9",
      examTitle,
      schoolName,
      city,
      shift,
      medium,
      rows,
    }),
    [selected.curriculum?.nameEn, selected.grade?.nameEn, examTitle, schoolName, city, shift, medium, rows],
  );
  const prepared = useMemo(() => prepareDateSheetRows(rows), [rows]);
  const validation = useMemo(() => validateDateSheet(sheet), [sheet]);
  const showEn = medium !== "ur";
  const showUr = medium !== "en";

  function updateRow(id: string, patch: Partial<DateSheetRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  function moveRow(id: string, direction: -1 | 1) {
    setRows((prev) => {
      const index = prev.findIndex((row) => row.id === id);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  }

  async function downloadPdf() {
    if (!validation.ok) {
      setMessage(validation.errors[0] ?? "Fix the date sheet before export.");
      return;
    }
    setMessage("Preparing date sheet PDF…");
    const res = await fetch("/api/academic/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "datesheet", sheet }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Could not download the date sheet PDF."));
      return;
    }
    await downloadResponseFile(res, "exam-date-sheet.pdf");
    setMessage("Date sheet PDF downloaded.");
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Academic Suite</p>
        <h1 className="text-2xl font-bold">Exam Date Sheet</h1>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">Build a crisp A4 date sheet with automatic weekdays, print, PDF, and WhatsApp share.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/syllabus-planner" className="btn-ghost px-3 py-1.5 text-sm">
            Syllabus Planner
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
            const grade = pickCatalogSelection(catalog, next.curriculumId, next.gradeId, next.subjectId).grade;
            const names = grade?.subjects.map((subject) => subject.nameEn) ?? [];
            if (names.length) setRows(defaultDateSheetRows(names));
          }}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium">Exam title</span>
            <input className="w-full rounded-xl px-3 py-2" value={examTitle} onChange={(e) => setExamTitle(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">School name</span>
            <input className="w-full rounded-xl px-3 py-2" value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">City</span>
            <input className="w-full rounded-xl px-3 py-2" value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Shift</span>
            <select className="w-full rounded-xl px-3 py-2" value={shift} onChange={(e) => setShift(e.target.value as DateSheetShift)}>
              <option>Morning</option>
              <option>Evening</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium">Header medium</span>
            <select className="w-full rounded-xl px-3 py-2" value={medium} onChange={(e) => setMedium(e.target.value as DateSheetMedium)}>
              <option value="en">English</option>
              <option value="ur">Urdu</option>
              <option value="dual">Dual EN + UR</option>
            </select>
          </label>
        </div>
        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={row.id} className="grid gap-2 rounded-xl border border-[var(--th-border)] p-2 md:grid-cols-6">
              <input className="rounded-lg px-2 py-1.5 text-sm" value={row.subject} onChange={(e) => updateRow(row.id, { subject: e.target.value })} placeholder="Subject" />
              <input type="date" className="rounded-lg px-2 py-1.5 text-sm" value={row.date} onChange={(e) => updateRow(row.id, { date: e.target.value })} />
              <input type="time" className="rounded-lg px-2 py-1.5 text-sm" value={row.startTime} onChange={(e) => updateRow(row.id, { startTime: e.target.value })} />
              <input type="time" className="rounded-lg px-2 py-1.5 text-sm" value={row.endTime} onChange={(e) => updateRow(row.id, { endTime: e.target.value })} />
              <input type="number" className="rounded-lg px-2 py-1.5 text-sm" value={row.marks} onChange={(e) => updateRow(row.id, { marks: Number(e.target.value) })} />
              <input className="rounded-lg px-2 py-1.5 text-sm" value={row.room} onChange={(e) => updateRow(row.id, { room: e.target.value })} placeholder="Room" />
              <input
                className="rounded-lg px-2 py-1.5 text-sm md:col-span-4"
                value={row.instructions}
                onChange={(e) => updateRow(row.id, { instructions: e.target.value })}
                placeholder="Instructions"
              />
              <div className="flex flex-wrap gap-1 md:col-span-2">
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => moveRow(row.id, -1)} disabled={index === 0}>
                  Up
                </button>
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => moveRow(row.id, 1)} disabled={index === rows.length - 1}>
                  Down
                </button>
                <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setRows((prev) => prev.filter((item) => item.id !== row.id))}>
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-ghost px-3 py-2 text-sm"
            onClick={() =>
              setRows((prev) => [
                ...prev,
                {
                  id: `row-${prev.length + 1}-${prev.map((row) => row.id).join("").length}`,
                  subject: selected.subject?.nameEn ?? "",
                  date: "2027-03-24",
                  startTime: "09:00",
                  endTime: "12:00",
                  marks: 75,
                  room: "",
                  instructions: "",
                },
              ])
            }
          >
            Add subject
          </button>
          <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>
            Print A4
          </button>
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={downloadPdf}>
            Download PDF
          </button>
          <WhatsAppShareButton
            share={{
              title: examTitle,
              classLabel: selected.grade?.nameEn,
              subject: selected.subject?.nameEn,
              url: "/date-sheet",
            }}
          />
        </div>
        {!validation.ok ? <p className="text-sm text-[var(--th-danger)]">{validation.errors[0]}</p> : null}
        {message ? <p className="text-sm">{message}</p> : null}
      </div>

      <ScaledPreview>
        <section className="a4-sheet bg-white p-8 text-black">
          <h2 className="text-center text-xl font-black">{schoolName}</h2>
          {showUr ? (
            <p className="font-urdu text-center text-lg" dir="rtl">
              {schoolName}
            </p>
          ) : null}
          <p className="text-center text-lg font-bold">{examTitle}</p>
          {showUr ? (
            <p className="font-urdu text-center" dir="rtl">
              تاریخ نامہ امتحان
            </p>
          ) : null}
          <p className="text-center text-sm">
            {sheet.board} · {sheet.classLabel} · {city} · {shift} Shift
          </p>
          <table className="mt-4 w-full border-collapse text-xs">
            <thead>
              <tr>
                {(showUr && !showEn ? ["مضمون", "تاریخ", "دن", "وقت", "نمبر", "کمرہ"] : ["Subject", "Date", "Day", "Time", "Marks", "Room"]).map((header) => (
                  <th key={header} className="border-2 border-black p-1.5">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {prepared.map((row) => (
                <tr key={row.id}>
                  <td className="border-2 border-black p-1.5">{row.subject}</td>
                  <td className="border-2 border-black p-1.5">{row.displayDate}</td>
                  <td className="border-2 border-black p-1.5">
                    {showEn ? row.dayEn : ""}
                    {showEn && showUr ? " / " : ""}
                    {showUr ? <span className="font-urdu">{row.dayUr}</span> : null}
                  </td>
                  <td className="border-2 border-black p-1.5">
                    {row.startTime}–{row.endTime}
                  </td>
                  <td className="border-2 border-black p-1.5">{row.marks}</td>
                  <td className="border-2 border-black p-1.5">{row.room}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-4 text-xs">
            <p className="font-bold">Instructions / ہدایات</p>
            {showEn
              ? DATE_SHEET_INSTRUCTIONS_EN.map((line) => (
                  <p key={line} className="mt-1">
                    • {line}
                  </p>
                ))
              : null}
            {showUr
              ? DATE_SHEET_INSTRUCTIONS_UR.map((line) => (
                  <p key={line} className="font-urdu mt-1" dir="rtl">
                    • {line}
                  </p>
                ))
              : null}
          </div>
        </section>
      </ScaledPreview>
    </div>
  );
}
