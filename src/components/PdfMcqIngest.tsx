"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import {
  applyAnswerKey,
  blankPdfMcqRow,
  parseAnswerKeyText,
  rowIsInvalid,
  validatePdfMcqRow,
  type DuplicateAction,
  type PdfMcqRow,
} from "@/lib/pdf-mcq";
import type { CatalogCurriculum } from "@/lib/types";

type FilterTab = "all" | "review" | "invalid" | "duplicates";

const LETTERS = ["A", "B", "C", "D"] as const;

function sortedChapters<T extends { nameEn: string; sortOrder?: number }>(chapters: T[]) {
  return [...chapters].sort((a, b) => {
    const aOrder = a.sortOrder && a.sortOrder > 0 ? a.sortOrder : Number.POSITIVE_INFINITY;
    const bOrder = b.sortOrder && b.sortOrder > 0 ? b.sortOrder : Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.nameEn.localeCompare(b.nameEn);
  });
}

export function PdfMcqIngest({ catalog }: { catalog: CatalogCurriculum[] }) {
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [smartSyllabus, setSmartSyllabus] = useState("ptb-alp-2026");
  const [file, setFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [rows, setRows] = useState<PdfMcqRow[]>([]);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<{ inserted: number; updated: number; skipped: number } | null>(null);
  const [parsedOk, setParsedOk] = useState(false);
  const [answerKeyFile, setAnswerKeyFile] = useState<File | null>(null);
  const [bulkKey, setBulkKey] = useState("");
  const [parseEngine, setParseEngine] = useState("");

  useEffect(() => {
    const ptb = catalog.find((item) => item.slug === "ptb") ?? catalog[0];
    const grade = ptb?.grades[0];
    const subject = grade?.subjects.find((item) => item.slug === "biology") ?? grade?.subjects[0];
    if (ptb && grade && subject) {
      setCurriculumId(ptb.id);
      setGradeId(grade.id);
      setSubjectId(subject.id);
      setChapterId(sortedChapters(subject.chapters)[0]?.id ?? "");
    }
  }, [catalog]);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (!subjectId || rows.length === 0) return;
    const handle = window.setTimeout(() => {
      fetch("/api/ingest/pdf-mcq/check-duplicates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId,
          chapterId,
          rows: rows.map((row) => ({ localId: row.localId, stemEn: row.stemEn, stemUr: row.stemUr })),
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          const matches = new Map<string, PdfMcqRow["duplicateMatch"]>(
            (data.matches ?? []).map((item: { localId: string; duplicateMatch: PdfMcqRow["duplicateMatch"] }) => [
              item.localId,
              item.duplicateMatch,
            ]),
          );
          setRows((prev) =>
            prev.map((row) => {
              const duplicateMatch = matches.has(row.localId) ? matches.get(row.localId) ?? null : row.duplicateMatch;
              if (duplicateMatch?.id === row.duplicateMatch?.id) return row;
              return { ...row, duplicateMatch, duplicateAction: duplicateMatch ? row.duplicateAction : "skip" };
            }),
          );
        })
        .catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(handle);
    // Recheck when stems change. duplicateMatch updates must not retrigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId, chapterId, rows.map((row) => `${row.localId}\n${row.stemEn}\n${row.stemUr}`).join("\n")]);

  const curriculum = catalog.find((item) => item.id === curriculumId);
  const grades = curriculum?.grades ?? [];
  const subjects = grades.find((item) => item.id === gradeId)?.subjects ?? [];
  const chapters = sortedChapters(subjects.find((item) => item.id === subjectId)?.chapters ?? []);

  const evaluated = useMemo(
    () =>
      rows.map((row) => {
        const skippedDuplicate = Boolean(row.duplicateMatch) && row.duplicateAction === "skip";
        const errors = skippedDuplicate ? {} : validatePdfMcqRow(row);
        return { row, errors, invalid: rowIsInvalid(errors) };
      }),
    [rows],
  );

  const counts = {
    all: evaluated.length,
    review: evaluated.filter((item) => item.row.needsReview).length,
    invalid: evaluated.filter((item) => item.invalid).length,
    duplicates: evaluated.filter((item) => item.row.duplicateMatch).length,
  };

  const visible = evaluated.filter((item) => {
    if (filter === "review") return item.row.needsReview;
    if (filter === "invalid") return item.invalid;
    if (filter === "duplicates") return Boolean(item.row.duplicateMatch);
    return true;
  });

  const blocking = evaluated.some((item) => item.invalid);

  function updateRow(localId: string, patch: Partial<PdfMcqRow>) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        const next = { ...row, ...patch };
        const errors = validatePdfMcqRow(next);
        const editedContent = Object.keys(patch).some((key) => key !== "duplicateAction");
        return {
          ...next,
          needsReview: editedContent ? rowIsInvalid(errors) : next.needsReview,
          reviewReasons: editedContent && !rowIsInvalid(errors) ? [] : next.reviewReasons,
        };
      }),
    );
  }

  function onPdf(next: File | null) {
    setSummary(null);
    setRows([]);
    setParsedOk(false);
    setParseEngine("");
    setMessage("");
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    if (!next) {
      setFile(null);
      setPdfUrl(null);
      return;
    }
    const nameOk = next.name.toLowerCase().endsWith(".pdf");
    const typeOk = !next.type || next.type === "application/pdf" || next.type === "application/x-pdf";
    if (!nameOk || !typeOk) {
      setFile(null);
      setPdfUrl(null);
      setMessageTone("error");
      setMessage("Only .pdf files are accepted.");
      return;
    }
    if (next.size > 20 * 1024 * 1024) {
      setFile(null);
      setPdfUrl(null);
      setMessageTone("error");
      setMessage("PDF exceeds the 20 MB size limit.");
      return;
    }
    setFile(next);
    setPdfUrl(URL.createObjectURL(next));
    setPage(1);
  }

  async function parsePdf() {
    if (!curriculumId || !gradeId || !subjectId || !chapterId) {
      setMessageTone("error");
      setMessage("Select Board/Curriculum, Class, Subject, and Chapter first.");
      return;
    }
    if (!file) {
      setMessageTone("error");
      setMessage("Upload a PDF file first.");
      return;
    }
    setBusy(true);
    setSummary(null);
    const form = new FormData();
    form.set("file", file);
    form.set("curriculumId", curriculumId);
    form.set("gradeId", gradeId);
    form.set("subjectId", subjectId);
    form.set("chapterId", chapterId);
    form.set("smartSyllabus", smartSyllabus);
    if (answerKeyFile) form.set("answerKey", answerKeyFile);
    const res = await fetch("/api/ingest/pdf-mcq/parse", { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setParsedOk(false);
      setRows([]);
      setMessageTone("error");
      setMessage(data.error || "Could not parse the PDF.");
      return;
    }
    setParsedOk(true);
    setRows(data.rows ?? []);
    setPageCount(data.pageCount ?? 1);
    setParseEngine(data.engine ?? "");
    setMessageTone("ok");
    setMessage(
      `Parsed ${(data.rows ?? []).length} MCQ rows locally with ${data.engine}. Nothing was saved to PostgreSQL.`,
    );
  }

  async function saveRows() {
    if (blocking) {
      setMessageTone("error");
      setMessage("Fix or delete every invalid row before saving.");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/ingest/pdf-mcq/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId,
        gradeId,
        subjectId,
        chapterId,
        rows: rows.map((row) => ({
          localId: row.localId,
          stemEn: row.stemEn,
          stemUr: row.stemUr,
          optionsEn: row.optionsEn,
          optionsUr: row.optionsUr,
          correctOptionIndex: row.correctOptionIndex,
          difficulty: row.difficulty,
          marks: row.marks,
          smartSyllabus: row.smartSyllabus,
          duplicateAction: row.duplicateAction,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessageTone("error");
      setMessage(data.error || "Save was blocked.");
      return;
    }
    setSummary({ inserted: data.inserted, updated: data.updated, skipped: data.skipped });
    setMessageTone("ok");
    setMessage(`Saved. Inserted ${data.inserted}, updated ${data.updated}, skipped ${data.skipped}.`);
  }

  return (
    <GlassCard3D className="p-4" tilt={false}>
      <div className="mb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">AI-less PDF MCQ entry</p>
        <h2 className="text-xl font-bold text-[var(--th-text)]">Parse locally, review by hand, then save</h2>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          No model calls. Ambiguous stems, options, and keys stay blank until you fill them.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <label className="text-xs text-[var(--th-text-2)]">
          Board / Curriculum
          <select
            className="mt-1 w-full rounded-xl px-3 py-2"
            value={curriculumId}
            onChange={(e) => {
              const next = catalog.find((item) => item.id === e.target.value);
              const grade = next?.grades[0];
              const subject = grade?.subjects[0];
              setCurriculumId(e.target.value);
              setGradeId(grade?.id ?? "");
              setSubjectId(subject?.id ?? "");
              setChapterId(sortedChapters(subject?.chapters ?? [])[0]?.id ?? "");
            }}
          >
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--th-text-2)]">
          Class
          <select
            className="mt-1 w-full rounded-xl px-3 py-2"
            value={gradeId}
            onChange={(e) => {
              const grade = grades.find((item) => item.id === e.target.value);
              const subject = grade?.subjects[0];
              setGradeId(e.target.value);
              setSubjectId(subject?.id ?? "");
              setChapterId(sortedChapters(subject?.chapters ?? [])[0]?.id ?? "");
            }}
          >
            {grades.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--th-text-2)]">
          Subject
          <select
            className="mt-1 w-full rounded-xl px-3 py-2"
            value={subjectId}
            onChange={(e) => {
              const subject = subjects.find((item) => item.id === e.target.value);
              setSubjectId(e.target.value);
              setChapterId(sortedChapters(subject?.chapters ?? [])[0]?.id ?? "");
            }}
          >
            {subjects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--th-text-2)]">
          Chapter
          <select className="mt-1 w-full rounded-xl px-3 py-2" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            {chapters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--th-text-2)]">
          Smart Syllabus
          <select className="mt-1 w-full rounded-xl px-3 py-2" value={smartSyllabus} onChange={(e) => setSmartSyllabus(e.target.value)}>
            <option value="ptb-alp-2026">ptb-alp-2026</option>
            <option value="ptb-pairing-2026">ptb-pairing-2026</option>
            <option value="qudurat-2026-blueprint">qudurat-2026-blueprint</option>
          </select>
        </label>
      </div>

      <div className="mt-4 rounded-2xl border border-dashed border-[var(--th-border)] p-4">
        <p className="text-sm text-[var(--th-text-2)]">Upload a PDF only. Maximum size 20 MB.</p>
        <input
          className="mt-3 block w-full text-sm"
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => onPdf(e.target.files?.[0] ?? null)}
        />
        <label className="mt-3 block text-xs text-[var(--th-text-2)]">
          Optional companion answer key PDF
          <input
            className="mt-1 block w-full text-sm"
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => setAnswerKeyFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <button type="button" onClick={parsePdf} disabled={busy} className="btn-primary mt-3 px-4 py-2 text-sm">
          Parse PDF locally
        </button>
      </div>

      {message ? (
        <p className={`mt-3 text-sm ${messageTone === "error" ? "text-[var(--th-warn)]" : "text-[var(--th-accent-2)]"}`}>{message}</p>
      ) : null}
      {summary ? (
        <p className="mt-2 rounded-xl border border-[var(--th-accent-2)] bg-[var(--th-surface-2)] px-3 py-2 text-sm text-[var(--th-accent-2)]">
          Save summary: inserted {summary.inserted}, updated {summary.updated}, skipped {summary.skipped}.
        </p>
      ) : null}

      {pdfUrl && parsedOk ? (
        <div className="mt-4 space-y-3">
          {parseEngine === "pdfjs" ? (
            <div className="rounded-xl border border-[var(--th-pop)] bg-[#fff4e5] px-3 py-2 text-sm text-[var(--th-warn)]">
              Fallback pdfjs engine was used because Python PyMuPDF was unavailable. Table-layout PDFs and Urdu Nastaleeq text may lose formatting. Install PyMuPDF with `python -m pip install pymupdf`.
            </div>
          ) : null}
        <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.2fr)]">
          <div className="xl:sticky xl:top-4 xl:self-start">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="font-semibold text-[var(--th-text)]">Original PDF</h3>
              <div className="flex items-center gap-2 text-sm">
                <button type="button" className="btn-ghost px-2 py-1" onClick={() => setPage((n) => Math.max(1, n - 1))}>
                  Prev
                </button>
                <span>
                  Page {page} / {pageCount}
                </span>
                <button
                  type="button"
                  className="btn-ghost px-2 py-1"
                  onClick={() => setPage((n) => Math.min(pageCount, n + 1))}
                >
                  Next
                </button>
              </div>
            </div>
            <iframe
              key={`${pdfUrl}-${page}`}
              title="Uploaded PDF preview"
              src={`${pdfUrl}#page=${page}&view=FitH`}
              className="h-[720px] w-full rounded-xl border border-[var(--th-border)] bg-white"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All"],
                  ["review", "Needs Review"],
                  ["invalid", "Invalid"],
                  ["duplicates", "Duplicates"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-full px-3 py-1 text-xs ${filter === id ? "bg-[var(--th-accent)] text-white" : "bg-[var(--th-highlight-soft)] text-[var(--th-text)]"}`}
                >
                  {label} ({counts[id]})
                </button>
              ))}
              <button
                type="button"
                className="btn-ghost px-3 py-1 text-xs"
                onClick={() => setRows((prev) => [...prev, blankPdfMcqRow(`manual-${prev.length + 1}-${Date.now()}`, smartSyllabus)])}
              >
                Add New MCQ Row
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[240px] flex-1 text-xs text-[var(--th-text-2)]">
                Bulk paste answer key: 1-B, 2-A, ...
                <input
                  className="mt-1 w-full rounded-xl px-2 py-1.5 text-sm"
                  value={bulkKey}
                  onChange={(e) => setBulkKey(e.target.value)}
                  placeholder="1-B, 2-A, 3-C"
                />
              </label>
              <button
                type="button"
                className="btn-ghost px-3 py-1.5 text-xs"
                onClick={() => setRows((prev) => applyAnswerKey(prev, parseAnswerKeyText(bulkKey)))}
              >
                Apply answer key
              </button>
            </div>

            {visible.map(({ row, errors, invalid }) => (
              <div
                key={row.localId}
                className={`rounded-2xl border p-3 ${invalid ? "border-[var(--th-pop)] bg-[#fff8ee]" : "border-[var(--th-border)] bg-[var(--th-surface)]"}`}
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  {row.needsReview ? <span className="rounded-full bg-[#fff4e5] px-2 py-1 text-[var(--th-warn)]">Needs review</span> : null}
                  {invalid ? <span className="rounded-full bg-[#ffe8e4] px-2 py-1 text-[var(--th-danger)]">Invalid</span> : null}
                  {row.duplicateMatch ? (
                    <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-1 text-[var(--th-accent)]">Duplicate of existing question</span>
                  ) : null}
                  <button
                    type="button"
                    className="btn-ghost ml-auto px-2 py-1"
                    onClick={() => setRows((prev) => prev.filter((item) => item.localId !== row.localId))}
                  >
                    Delete Row
                  </button>
                </div>
                {row.reviewReasons.length ? (
                  <ul className="mb-2 list-disc pl-5 text-xs text-[var(--th-warn)]">
                    {row.reviewReasons.map((reason, reasonIndex) => (
                      <li key={`${row.localId}-${reasonIndex}-${reason}`}>{reason}</li>
                    ))}
                  </ul>
                ) : null}
                {row.duplicateMatch ? (
                  <div className="mb-2 rounded-xl border border-[var(--th-accent)] p-2 text-xs text-[var(--th-text)]">
                    <p>Matches existing stem: {row.duplicateMatch.stemEn}</p>
                    <div className="mt-2 flex gap-3">
                      {(["skip", "update"] as DuplicateAction[]).map((action) => (
                        <label key={action} className="inline-flex items-center gap-1">
                          <input
                            type="radio"
                            name={`dup-${row.localId}`}
                            checked={row.duplicateAction === action}
                            onChange={() => updateRow(row.localId, { duplicateAction: action })}
                          />
                          {action === "skip" ? "Skip" : "Update existing"}
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}

                <label className="block text-xs text-[var(--th-text-2)]">
                  Stem EN
                  <textarea
                    className={`mt-1 w-full rounded-xl p-2 text-sm ${errors.stemEn ? "border border-[var(--th-pop)]" : ""}`}
                    rows={2}
                    value={row.stemEn}
                    onChange={(e) => updateRow(row.localId, { stemEn: e.target.value })}
                  />
                  {errors.stemEn ? <span className="text-[var(--th-warn)]">{errors.stemEn}</span> : null}
                </label>
                <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                  Stem UR
                  <textarea
                    dir="rtl"
                    className={`font-urdu mt-1 w-full rounded-xl p-2 text-sm ${errors.stemUr ? "border border-[var(--th-pop)]" : ""}`}
                    rows={2}
                    value={row.stemUr}
                    onChange={(e) => updateRow(row.localId, { stemUr: e.target.value })}
                  />
                  {errors.stemUr ? <span className="text-[var(--th-warn)]">{errors.stemUr}</span> : null}
                </label>

                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {LETTERS.map((letter, index) => (
                    <label key={`en-${letter}`} className="text-xs text-[var(--th-text-2)]">
                      Option {letter} EN
                      <input
                        className={`mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${errors.optionsEn ? "border border-[var(--th-pop)]" : ""}`}
                        value={row.optionsEn[index]}
                        onChange={(e) => {
                          const optionsEn = [...row.optionsEn] as PdfMcqRow["optionsEn"];
                          optionsEn[index] = e.target.value;
                          updateRow(row.localId, { optionsEn });
                        }}
                      />
                    </label>
                  ))}
                </div>
                {errors.optionsEn ? <p className="mt-1 text-xs text-[var(--th-warn)]">{errors.optionsEn}</p> : null}
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  {LETTERS.map((letter, index) => (
                    <label key={`ur-${letter}`} className="text-xs text-[var(--th-text-2)]">
                      Option {letter} UR
                      <input
                        dir="rtl"
                        className={`font-urdu mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${errors.optionsUr ? "border border-[var(--th-pop)]" : ""}`}
                        value={row.optionsUr[index]}
                        onChange={(e) => {
                          const optionsUr = [...row.optionsUr] as PdfMcqRow["optionsUr"];
                          optionsUr[index] = e.target.value;
                          updateRow(row.localId, { optionsUr });
                        }}
                      />
                    </label>
                  ))}
                </div>
                {errors.optionsUr ? <p className="mt-1 text-xs text-[var(--th-warn)]">{errors.optionsUr}</p> : null}

                <div className="mt-2 grid gap-2 md:grid-cols-3">
                  <label className="text-xs text-[var(--th-text-2)]">
                    Correct option
                    <select
                      className={`mt-1 w-full rounded-xl px-2 py-1.5 ${errors.correctOptionIndex ? "border border-[var(--th-pop)]" : ""}`}
                      value={row.correctOptionIndex ?? ""}
                      onChange={(e) =>
                        updateRow(row.localId, {
                          correctOptionIndex: e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                    >
                      <option value="">Select</option>
                      {LETTERS.map((letter, index) => (
                        <option key={letter} value={index}>
                          {letter}
                        </option>
                      ))}
                    </select>
                    {errors.correctOptionIndex ? <span className="text-[var(--th-warn)]">{errors.correctOptionIndex}</span> : null}
                    <div className="mt-1 flex gap-1">
                      {LETTERS.map((letter, index) => (
                        <button
                          key={letter}
                          type="button"
                          className={`rounded-full px-2 py-0.5 text-xs ${row.correctOptionIndex === index ? "bg-[var(--th-accent-2)] text-white" : "bg-[var(--th-highlight-soft)]"}`}
                          onClick={() => updateRow(row.localId, { correctOptionIndex: index })}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  </label>
                  <label className="text-xs text-[var(--th-text-2)]">
                    Difficulty
                    <select
                      className="mt-1 w-full rounded-xl px-2 py-1.5"
                      value={row.difficulty}
                      onChange={(e) => updateRow(row.localId, { difficulty: e.target.value as PdfMcqRow["difficulty"] })}
                    >
                      <option value="easy">easy</option>
                      <option value="medium">medium</option>
                      <option value="hard">hard</option>
                    </select>
                  </label>
                  <label className="text-xs text-[var(--th-text-2)]">
                    Marks
                    <input
                      type="number"
                      min={1}
                      className={`mt-1 w-full rounded-xl px-2 py-1.5 ${errors.marks ? "border border-[var(--th-pop)]" : ""}`}
                      value={row.marks}
                      onChange={(e) => updateRow(row.localId, { marks: Number(e.target.value) })}
                    />
                    {errors.marks ? <span className="text-[var(--th-warn)]">{errors.marks}</span> : null}
                  </label>
                </div>
                <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                  Smart Syllabus tag
                  <input
                    className={`mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${errors.smartSyllabus ? "border border-[var(--th-pop)]" : ""}`}
                    value={row.smartSyllabus}
                    onChange={(e) => updateRow(row.localId, { smartSyllabus: e.target.value })}
                  />
                </label>
                {errors.row ? <p className="mt-1 text-xs text-[var(--th-warn)]">{errors.row}</p> : null}
              </div>
            ))}

            <button
              type="button"
              onClick={saveRows}
              disabled={busy || blocking || rows.length === 0}
              className="btn-emerald px-4 py-2 text-sm disabled:opacity-50"
            >
              Approve & Save to DB
            </button>
            {blocking ? <p className="text-sm text-[var(--th-warn)]">Save stays blocked until invalid rows are fixed or deleted.</p> : null}
          </div>
        </div>
      </div>
      ) : null}
    </GlassCard3D>
  );
}
