"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import { matchChapter, subjectSlugFromHeader, type ChapterMatch } from "@/lib/chapter-match";
import {
  applyAnswerKey,
  blankPdfMcqRow,
  parseAnswerKeyText,
  rowIsInvalid,
  validatePdfMcqRow,
  type DuplicateAction,
  type PdfMcqRow,
} from "@/lib/pdf-mcq";
import {
  blankPdfSubjectiveRow,
  subjectiveRowIsInvalid,
  validatePdfSubjectiveRow,
  type PdfSubjectiveRow,
  type SubjectiveQuestionType,
} from "@/lib/pdf-subjective";
import type { CatalogCurriculum } from "@/lib/types";

type FilterTab = "all" | "review" | "invalid" | "duplicates";
type QuestionTypeChoice = "mcq" | SubjectiveQuestionType;
type QueueStatus = "queued" | "parsing" | "parsed" | "error" | "saved";

type QueueFile = {
  id: string;
  file: File;
  pdfUrl: string;
  chapterId: string;
  chapterLocked: boolean;
  match: ChapterMatch;
  status: QueueStatus;
  engine: string;
  pageCount: number;
  page: number;
  headerText: string;
  mcqRows: PdfMcqRow[];
  subjectiveRows: PdfSubjectiveRow[];
  error: string;
  summary: { inserted: number; updated: number; skipped: number } | null;
};

const LETTERS = ["A", "B", "C", "D"] as const;

function sortedChapters<T extends { nameEn: string; sortOrder?: number }>(chapters: T[]) {
  return [...chapters].sort((a, b) => {
    const aOrder = a.sortOrder && a.sortOrder > 0 ? a.sortOrder : Number.POSITIVE_INFINITY;
    const bOrder = b.sortOrder && b.sortOrder > 0 ? b.sortOrder : Number.POSITIVE_INFINITY;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.nameEn.localeCompare(b.nameEn);
  });
}

function isPdfFile(file: File) {
  const nameOk = file.name.toLowerCase().endsWith(".pdf");
  const typeOk = !file.type || file.type === "application/pdf" || file.type === "application/x-pdf";
  return nameOk && typeOk && file.size > 0 && file.size <= 20 * 1024 * 1024;
}

export function PdfMcqIngest({ catalog }: { catalog: CatalogCurriculum[] }) {
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [smartSyllabus, setSmartSyllabus] = useState("ptb-alp-2026");
  const [boardTag, setBoardTag] = useState("PTB");
  const [questionType, setQuestionType] = useState<QuestionTypeChoice>("mcq");
  const [queue, setQueue] = useState<QueueFile[]>([]);
  const [activeId, setActiveId] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");
  const [busy, setBusy] = useState(false);
  const [batchSummary, setBatchSummary] = useState<{
    total: { inserted: number; updated: number; skipped: number };
    perFile: { fileName: string; inserted: number; updated: number; skipped: number }[];
  } | null>(null);
  const [answerKeyFile, setAnswerKeyFile] = useState<File | null>(null);
  const [bulkKey, setBulkKey] = useState("");
  const [dragOver, setDragOver] = useState(false);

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
      for (const item of queue) URL.revokeObjectURL(item.pdfUrl);
    };
    // Revoke object URLs only when the component unmounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const curriculum = catalog.find((item) => item.id === curriculumId);
  const grades = curriculum?.grades ?? [];
  const subjects = grades.find((item) => item.id === gradeId)?.subjects ?? [];
  const chapters = sortedChapters(subjects.find((item) => item.id === subjectId)?.chapters ?? []);
  const active = queue.find((item) => item.id === activeId) ?? queue[0] ?? null;
  const activeStemKey = (questionType === "mcq" ? active?.mcqRows : active?.subjectiveRows)
    ?.map((row) => `${row.localId}\n${row.stemEn}\n${row.stemUr}`)
    .join("\n");

  const evaluatedMcq = useMemo(() => {
    const rows = active?.mcqRows ?? [];
    return rows.map((row) => {
      const skippedDuplicate = Boolean(row.duplicateMatch) && row.duplicateAction === "skip";
      const errors = skippedDuplicate ? {} : validatePdfMcqRow(row);
      return { row, errors, invalid: rowIsInvalid(errors) };
    });
  }, [active?.mcqRows]);

  const evaluatedSubjective = useMemo(() => {
    const rows = active?.subjectiveRows ?? [];
    return rows.map((row) => {
      const skippedDuplicate = Boolean(row.duplicateMatch) && row.duplicateAction === "skip";
      const errors = skippedDuplicate ? {} : validatePdfSubjectiveRow(row);
      return { row, errors, invalid: subjectiveRowIsInvalid(errors) };
    });
  }, [active?.subjectiveRows]);

  const evaluated = questionType === "mcq" ? evaluatedMcq : evaluatedSubjective;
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

  function fileMeta(item: QueueFile) {
    const rows = questionType === "mcq" ? item.mcqRows : item.subjectiveRows;
    const invalid = rows.some((row) => {
      if (row.duplicateMatch && row.duplicateAction === "skip") return false;
      return questionType === "mcq"
        ? rowIsInvalid(validatePdfMcqRow(row as PdfMcqRow))
        : subjectiveRowIsInvalid(validatePdfSubjectiveRow(row as PdfSubjectiveRow));
    });
    const review = rows.some((row) => row.needsReview) || item.match.needsReview || !item.chapterId;
    const duplicates = rows.some((row) => row.duplicateMatch);
    const valid =
      (item.status === "parsed" || item.status === "saved") && rows.length > 0 && !invalid && !review && Boolean(item.chapterId);
    return { invalid, review, duplicates, valid, rows };
  }

  const readyFiles = queue.filter((item) => fileMeta(item).valid && item.status !== "saved");
  const allReady = queue.length > 0 && queue.every((item) => fileMeta(item).valid && item.status !== "saved");

  useEffect(() => {
    if (!subjectId || !active) return;
    const rows = questionType === "mcq" ? active.mcqRows : active.subjectiveRows;
    if (!rows.length) return;
    const handle = window.setTimeout(() => {
      const endpoint =
        questionType === "mcq" ? "/api/ingest/pdf-mcq/check-duplicates" : "/api/ingest/pdf-subjective/check-duplicates";
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId,
          chapterId: active.chapterId,
          questionType,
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
          setQueue((prev) =>
            prev.map((file) => {
              if (file.id !== active.id) return file;
              if (questionType === "mcq") {
                return {
                  ...file,
                  mcqRows: file.mcqRows.map((row) => {
                    const duplicateMatch = matches.has(row.localId) ? matches.get(row.localId) ?? null : row.duplicateMatch;
                    if (duplicateMatch?.id === row.duplicateMatch?.id) return row;
                    return { ...row, duplicateMatch, duplicateAction: duplicateMatch ? row.duplicateAction : "skip" };
                  }),
                };
              }
              return {
                ...file,
                subjectiveRows: file.subjectiveRows.map((row) => {
                  const duplicateMatch = matches.has(row.localId) ? matches.get(row.localId) ?? null : row.duplicateMatch;
                  if (duplicateMatch?.id === row.duplicateMatch?.id) return row;
                  return { ...row, duplicateMatch, duplicateAction: duplicateMatch ? row.duplicateAction : "skip" };
                }),
              };
            }),
          );
        })
        .catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(handle);
    // Recheck when stems change. duplicateMatch updates must not retrigger this effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    subjectId,
    questionType,
    active?.id,
    active?.chapterId,
    activeStemKey,
  ]);

  function remapQueue(nextChapters = chapters) {
    setQueue((prev) =>
      prev.map((item) => {
        if (item.chapterLocked) return item;
        const match = matchChapter({ filename: item.file.name, headerText: item.headerText, chapters: nextChapters });
        return { ...item, match, chapterId: match.chapterId ?? item.chapterId };
      }),
    );
  }

  function clearQueue() {
    setQueue((prev) => {
      for (const item of prev) URL.revokeObjectURL(item.pdfUrl);
      return [];
    });
    setActiveId("");
    setBatchSummary(null);
    setMessage("");
  }

  function addFiles(list: FileList | File[]) {
    const incoming = [...list];
    if (!incoming.length) return;
    const accepted: QueueFile[] = [];
    const seen = new Set(queue.map((item) => `${item.file.name}:${item.file.size}:${item.file.lastModified}`));
    for (const file of incoming) {
      if (!isPdfFile(file)) {
        setMessageTone("error");
        setMessage(`${file.name}: only .pdf files up to 20 MB are accepted.`);
        continue;
      }
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const match = matchChapter({ filename: file.name, chapters });
      accepted.push({
        id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        pdfUrl: URL.createObjectURL(file),
        chapterId: match.chapterId ?? chapterId,
        chapterLocked: false,
        match,
        status: "queued",
        engine: "",
        pageCount: 1,
        page: 1,
        headerText: "",
        mcqRows: [],
        subjectiveRows: [],
        error: "",
        summary: null,
      });
    }
    if (!accepted.length) return;
    setQueue((prev) => [...prev, ...accepted]);
    setActiveId((current) => current || accepted[0]?.id || "");
    setBatchSummary(null);
    setMessageTone("ok");
    setMessage(`Queued ${accepted.length} PDF${accepted.length === 1 ? "" : "s"}. Confirm each chapter, then parse locally.`);
  }

  function removeFile(id: string) {
    setQueue((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.pdfUrl);
      const next = prev.filter((item) => item.id !== id);
      setActiveId((current) => (current === id ? next[0]?.id ?? "" : current));
      return next;
    });
  }

  function updateActive(patch: Partial<QueueFile>) {
    if (!active) return;
    setQueue((prev) => prev.map((item) => (item.id === active.id ? { ...item, ...patch } : item)));
  }

  function updateMcqRow(localId: string, patch: Partial<PdfMcqRow>) {
    if (!active) return;
    setQueue((prev) =>
      prev.map((file) => {
        if (file.id !== active.id) return file;
        return {
          ...file,
          mcqRows: file.mcqRows.map((row) => {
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
        };
      }),
    );
  }

  function updateSubjectiveRow(localId: string, patch: Partial<PdfSubjectiveRow>) {
    if (!active) return;
    setQueue((prev) =>
      prev.map((file) => {
        if (file.id !== active.id) return file;
        return {
          ...file,
          subjectiveRows: file.subjectiveRows.map((row) => {
            if (row.localId !== localId) return row;
            const next = { ...row, ...patch };
            const errors = validatePdfSubjectiveRow(next);
            const editedContent = Object.keys(patch).some((key) => key !== "duplicateAction");
            return {
              ...next,
              needsReview: editedContent ? subjectiveRowIsInvalid(errors) : next.needsReview,
              reviewReasons: editedContent && !subjectiveRowIsInvalid(errors) ? [] : next.reviewReasons,
            };
          }),
        };
      }),
    );
  }

  async function parseOne(item: QueueFile) {
    const chapterForParse = item.chapterId || chapterId;
    if (!curriculumId || !gradeId || !subjectId || !chapterForParse) {
      throw new Error(`${item.file.name}: select Board/Curriculum, Class, Subject, and Chapter first.`);
    }
    const form = new FormData();
    form.set("file", item.file);
    form.set("curriculumId", curriculumId);
    form.set("gradeId", gradeId);
    form.set("subjectId", subjectId);
    form.set("chapterId", chapterForParse);
    form.set("smartSyllabus", smartSyllabus);
    if (questionType === "mcq" && answerKeyFile) form.set("answerKey", answerKeyFile);
    if (questionType !== "mcq") form.set("questionType", questionType);
    const endpoint = questionType === "mcq" ? "/api/ingest/pdf-mcq/parse" : "/api/ingest/pdf-subjective/parse";
    const res = await fetch(endpoint, { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Could not parse ${item.file.name}.`);
    const headerText = String(data.headerText ?? "");
    const headerSlug = subjectSlugFromHeader(`${item.file.name}\n${headerText}`);
    const headerSubject = subjects.find((subject) => subject.slug === headerSlug);
    const nextChapters = headerSubject ? sortedChapters(headerSubject.chapters) : chapters;
    if (headerSubject && headerSubject.id !== subjectId) {
      setSubjectId(headerSubject.id);
      setChapterId(nextChapters[0]?.id ?? "");
    }
    const match = item.chapterLocked
      ? item.match
      : matchChapter({ filename: item.file.name, headerText, chapters: nextChapters });
    return {
      ...item,
      status: "parsed" as const,
      engine: String(data.engine ?? ""),
      pageCount: Number(data.pageCount ?? 1),
      headerText,
      match,
      chapterId: item.chapterLocked ? item.chapterId : match.chapterId ?? chapterForParse,
      mcqRows: questionType === "mcq" ? ((data.rows ?? []) as PdfMcqRow[]) : [],
      subjectiveRows: questionType === "mcq" ? [] : ((data.rows ?? []) as PdfSubjectiveRow[]),
      error: "",
      summary: null,
    };
  }

  async function parseQueue() {
    if (!queue.length) {
      setMessageTone("error");
      setMessage("Upload one or more PDF files first.");
      return;
    }
    setBusy(true);
    setBatchSummary(null);
    const next: QueueFile[] = [];
    for (const item of queue) {
      setQueue((prev) => prev.map((file) => (file.id === item.id ? { ...file, status: "parsing" } : file)));
      try {
        next.push(await parseOne(item));
      } catch (err) {
        next.push({
          ...item,
          status: "error",
          error: err instanceof Error ? err.message : "Parse failed.",
          mcqRows: [],
          subjectiveRows: [],
        });
      }
    }
    setQueue(next);
    setBusy(false);
    const failed = next.filter((item) => item.status === "error").length;
    setMessageTone(failed ? "error" : "ok");
    setMessage(
      failed
        ? `Parsed ${next.length - failed} of ${next.length} PDFs. ${failed} file${failed === 1 ? "" : "s"} need attention.`
        : `Parsed ${next.length} PDF${next.length === 1 ? "" : "s"} locally. Nothing was saved to PostgreSQL.`,
    );
  }

  function mcqPayload(rows: PdfMcqRow[]) {
    return rows.map((row) => ({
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
      needsReview: row.needsReview,
      reviewReasons: row.reviewReasons,
    }));
  }

  function subjectivePayload(rows: PdfSubjectiveRow[]) {
    return rows.map((row) => ({
      localId: row.localId,
      stemEn: row.stemEn,
      stemUr: row.stemUr,
      answerKeyEn: row.answerKeyEn,
      answerKeyUr: row.answerKeyUr,
      difficulty: row.difficulty,
      marks: row.marks,
      smartSyllabus: row.smartSyllabus,
      duplicateAction: row.duplicateAction,
    }));
  }

  async function saveFile(item: QueueFile) {
    const meta = fileMeta(item);
    if (!meta.valid) {
      setMessageTone("error");
      setMessage(`${item.file.name}: fix invalid rows and choose a chapter before saving.`);
      return;
    }
    setBusy(true);
    const endpoint = questionType === "mcq" ? "/api/ingest/pdf-mcq/save" : "/api/ingest/pdf-subjective/save";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId,
        gradeId,
        subjectId,
        chapterId: item.chapterId,
        questionType,
        boardTag,
        rows: questionType === "mcq" ? mcqPayload(item.mcqRows) : subjectivePayload(item.subjectiveRows),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessageTone("error");
      setMessage(data.error || "Save was blocked.");
      return;
    }
    setQueue((prev) =>
      prev.map((file) =>
        file.id === item.id
          ? { ...file, status: "saved", summary: { inserted: data.inserted, updated: data.updated, skipped: data.skipped } }
          : file,
      ),
    );
    setMessageTone("ok");
    setMessage(`${item.file.name}: inserted ${data.inserted}, updated ${data.updated}, skipped ${data.skipped}.`);
  }

  async function saveAll() {
    if (!allReady) {
      setMessageTone("error");
      setMessage("Approve & Save All stays blocked until every queued PDF is valid and mapped to a chapter.");
      return;
    }
    setBusy(true);
    const endpoint = questionType === "mcq" ? "/api/ingest/pdf-mcq/save-batch" : "/api/ingest/pdf-subjective/save-batch";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId,
        gradeId,
        subjectId,
        questionType,
        boardTag,
        files: queue.map((item) => ({
          fileName: item.file.name,
          chapterId: item.chapterId,
          rows: questionType === "mcq" ? mcqPayload(item.mcqRows) : subjectivePayload(item.subjectiveRows),
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setMessageTone("error");
      setMessage(data.error || "Batch save was blocked.");
      return;
    }
    setBatchSummary({ total: data.total, perFile: data.perFile ?? [] });
    setQueue((prev) => prev.map((file) => ({ ...file, status: "saved" })));
    setMessageTone("ok");
    setMessage(
      `Saved all files. Inserted ${data.total?.inserted ?? 0}, updated ${data.total?.updated ?? 0}, skipped ${data.total?.skipped ?? 0}.`,
    );
  }

  const typeLabel = questionType === "mcq" ? "MCQs" : questionType === "short" ? "Short Questions" : "Long Questions";

  return (
    <GlassCard3D className="p-4" tilt={false}>
      <div className="mb-3">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">AI-less PDF ingest</p>
        <h2 className="text-xl font-bold text-[var(--th-text)]">Queue PDFs, review by hand, then save</h2>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          No model calls. Ambiguous stems, options, and keys stay blank until you fill them.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" data-testid="question-type-selector">
        {(
          [
            ["mcq", "MCQs"],
            ["short", "Short Questions"],
            ["long", "Long Questions"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-testid={`question-type-${id}`}
            onClick={() => {
              setQuestionType(id);
              clearQueue();
            }}
            className={`rounded-full px-3 py-1.5 text-sm ${
              questionType === id ? "bg-[var(--th-accent)] text-white" : "bg-[var(--th-highlight-soft)] text-[var(--th-text)]"
            }`}
          >
            {label}
          </button>
        ))}
        <span className="th-pop-pill px-2.5 py-1 text-xs">{typeLabel}</span>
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
              const nextChapters = sortedChapters(subject?.chapters ?? []);
              setCurriculumId(e.target.value);
              setGradeId(grade?.id ?? "");
              setSubjectId(subject?.id ?? "");
              setChapterId(nextChapters[0]?.id ?? "");
              remapQueue(nextChapters);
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
              const nextChapters = sortedChapters(subject?.chapters ?? []);
              setGradeId(e.target.value);
              setSubjectId(subject?.id ?? "");
              setChapterId(nextChapters[0]?.id ?? "");
              remapQueue(nextChapters);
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
              const nextChapters = sortedChapters(subject?.chapters ?? []);
              setSubjectId(e.target.value);
              setChapterId(nextChapters[0]?.id ?? "");
              remapQueue(nextChapters);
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
          Default chapter
          <select className="mt-1 w-full rounded-xl px-3 py-2" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            {chapters.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[var(--th-text-2)]">
          Board tag
          <input className="mt-1 w-full rounded-xl px-3 py-2" value={boardTag} onChange={(e) => setBoardTag(e.target.value)} />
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

      <div
        className={`mt-4 rounded-2xl border border-dashed p-4 ${dragOver ? "border-[var(--th-highlight)] bg-[var(--th-highlight-soft)]" : "border-[var(--th-border)]"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <p className="text-sm text-[var(--th-text-2)]">
          Drag and drop one or more PDFs, or choose files. Maximum size 20 MB each.
        </p>
        <input
          data-testid="pdf-file-input"
          className="mt-3 block w-full text-sm"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {questionType === "mcq" ? (
          <label className="mt-3 block text-xs text-[var(--th-text-2)]">
            Optional companion answer key PDF
            <input
              className="mt-1 block w-full text-sm"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setAnswerKeyFile(e.target.files?.[0] ?? null)}
            />
          </label>
        ) : null}
        <button type="button" data-testid="parse-queue" onClick={parseQueue} disabled={busy} className="btn-primary mt-3 px-4 py-2 text-sm">
          Parse PDF{queue.length > 1 ? "s" : ""} locally
        </button>
      </div>

      {queue.length ? (
        <div className="mt-4 space-y-2" data-testid="file-queue">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-[var(--th-text)]">File queue</h3>
            <button
              type="button"
              data-testid="save-all"
              onClick={saveAll}
              disabled={busy || !allReady}
              className="btn-emerald px-3 py-1.5 text-sm disabled:opacity-50"
            >
              Approve & Save All
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {queue.map((item) => {
              const meta = fileMeta(item);
              const chapterName = chapters.find((chapter) => chapter.id === item.chapterId)?.nameEn ?? "Unmapped";
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`queue-tab-${item.file.name}`}
                  onClick={() => setActiveId(item.id)}
                  className={`rounded-2xl border px-3 py-2 text-left text-xs ${
                    active?.id === item.id ? "border-[var(--th-accent)] bg-[var(--th-surface)]" : "border-[var(--th-border)] bg-[var(--th-surface-2)]"
                  }`}
                >
                  <div className="font-semibold text-[var(--th-text)]">{item.file.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {item.status === "saved" ? <span className="th-aqua-pill px-2 py-0.5">Saved</span> : null}
                    {meta.valid && item.status !== "saved" ? <span className="th-aqua-pill px-2 py-0.5">Valid</span> : null}
                    {meta.review ? <span className="rounded-full bg-[#fff4e5] px-2 py-0.5 text-[var(--th-warn)]">Needs Review</span> : null}
                    {meta.invalid || item.status === "error" ? (
                      <span className="rounded-full bg-[#ffe8e4] px-2 py-0.5 text-[var(--th-danger)]">Invalid</span>
                    ) : null}
                    {meta.duplicates ? <span className="th-pop-pill px-2 py-0.5">Duplicates</span> : null}
                    <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-0.5">{chapterName}</span>
                    {item.engine ? <span className="rounded-full bg-white px-2 py-0.5">{item.engine}</span> : null}
                  </div>
                </button>
              );
            })}
          </div>
          {!allReady && queue.length > 1 ? (
            <p className="text-xs text-[var(--th-text-2)]">
              Approve & Save All enables when every queued file is valid. {readyFiles.length} of {queue.length} ready.
            </p>
          ) : null}
        </div>
      ) : null}

      {message ? (
        <p className={`mt-3 text-sm ${messageTone === "error" ? "text-[var(--th-warn)]" : "text-[var(--th-accent-2)]"}`}>{message}</p>
      ) : null}
      {batchSummary ? (
        <div className="mt-2 rounded-xl border border-[var(--th-accent-2)] bg-[var(--th-surface-2)] px-3 py-2 text-sm text-[var(--th-accent-2)]">
          <p>
            Save summary: inserted {batchSummary.total.inserted}, updated {batchSummary.total.updated}, skipped {batchSummary.total.skipped}.
          </p>
          {batchSummary.perFile.map((item) => (
            <p key={item.fileName}>
              {item.fileName}: inserted {item.inserted}, updated {item.updated}, skipped {item.skipped}
            </p>
          ))}
        </div>
      ) : null}

      {active ? (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <label className="text-xs text-[var(--th-text-2)]">
              Chapter for {active.file.name}
              <select
                data-testid="file-chapter-override"
                className="mt-1 w-full rounded-xl px-3 py-2"
                value={active.chapterId}
                onChange={(e) =>
                  updateActive({
                    chapterId: e.target.value,
                    chapterLocked: true,
                    match: {
                      chapterId: e.target.value,
                      source: "filename",
                      reason: "Chapter chosen by the operator.",
                      needsReview: false,
                    },
                  })
                }
              >
                <option value="">Choose a chapter</option>
                {chapters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn-ghost self-end px-3 py-2 text-sm" onClick={() => removeFile(active.id)}>
              Remove file
            </button>
          </div>
          <p className="text-xs text-[var(--th-text-2)]">{active.match.reason}</p>
          {active.error ? <p className="text-sm text-[var(--th-warn)]">{active.error}</p> : null}
          {active.summary ? (
            <p className="rounded-xl border border-[var(--th-accent-2)] bg-[var(--th-surface-2)] px-3 py-2 text-sm text-[var(--th-accent-2)]">
              Save summary: inserted {active.summary.inserted}, updated {active.summary.updated}, skipped {active.summary.skipped}.
            </p>
          ) : null}

          {active.status === "parsed" || active.status === "saved" ? (
            <>
              {active.engine === "pdfjs" ? (
                <div className="rounded-xl border border-[var(--th-pop)] bg-[#fff4e5] px-3 py-2 text-sm text-[var(--th-warn)]">
                  Fallback pdfjs engine was used because Python PyMuPDF was unavailable. Table-layout PDFs and Urdu Nastaleeq text may lose formatting. Install PyMuPDF with `python -m pip install pymupdf`.
                </div>
              ) : null}
              <div className="grid gap-4 xl:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.2fr)]">
                <div className="xl:sticky xl:top-4 xl:self-start">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-[var(--th-text)]">Original PDF</h3>
                    <div className="flex items-center gap-2 text-sm">
                      <button type="button" className="btn-ghost px-2 py-1" onClick={() => updateActive({ page: Math.max(1, active.page - 1) })}>
                        Prev
                      </button>
                      <span>
                        Page {active.page} / {active.pageCount}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost px-2 py-1"
                        onClick={() => updateActive({ page: Math.min(active.pageCount, active.page + 1) })}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                  <iframe
                    key={`${active.pdfUrl}-${active.page}`}
                    title="Uploaded PDF preview"
                    src={`${active.pdfUrl}#page=${active.page}&view=FitH`}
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
                      onClick={() => {
                        if (questionType === "mcq") {
                          updateActive({
                            mcqRows: [...active.mcqRows, blankPdfMcqRow(`manual-${active.mcqRows.length + 1}-${Date.now()}`, smartSyllabus)],
                          });
                        } else {
                          updateActive({
                            subjectiveRows: [
                              ...active.subjectiveRows,
                              blankPdfSubjectiveRow(`manual-${active.subjectiveRows.length + 1}-${Date.now()}`, questionType, smartSyllabus),
                            ],
                          });
                        }
                      }}
                    >
                      Add New {questionType === "mcq" ? "MCQ" : "Question"} Row
                    </button>
                  </div>

                  {questionType === "mcq" ? (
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
                        onClick={() => updateActive({ mcqRows: applyAnswerKey(active.mcqRows, parseAnswerKeyText(bulkKey)) })}
                      >
                        Apply answer key
                      </button>
                    </div>
                  ) : null}

                  {questionType === "mcq"
                    ? visible.map(({ row, errors, invalid }) => {
                        const mcq = row as PdfMcqRow;
                        const fieldErrors = errors as ReturnType<typeof validatePdfMcqRow>;
                        return (
                          <div
                            key={mcq.localId}
                            className={`rounded-2xl border p-3 ${invalid ? "border-[var(--th-pop)] bg-[#fff8ee]" : "border-[var(--th-border)] bg-[var(--th-surface)]"}`}
                          >
                            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                              {mcq.needsReview ? <span className="rounded-full bg-[#fff4e5] px-2 py-1 text-[var(--th-warn)]">Needs review</span> : null}
                              {invalid ? <span className="rounded-full bg-[#ffe8e4] px-2 py-1 text-[var(--th-danger)]">Invalid</span> : null}
                              {mcq.duplicateMatch ? <span className="th-pop-pill px-2 py-1 text-xs">Duplicate of existing question</span> : null}
                              <button
                                type="button"
                                className="btn-ghost ml-auto px-2 py-1"
                                onClick={() => updateActive({ mcqRows: active.mcqRows.filter((item) => item.localId !== mcq.localId) })}
                              >
                                Delete Row
                              </button>
                            </div>
                            {mcq.reviewReasons.length ? (
                              <ul className="mb-2 list-disc pl-5 text-xs text-[var(--th-warn)]">
                                {mcq.reviewReasons.map((reason, reasonIndex) => (
                                  <li key={`${mcq.localId}-${reasonIndex}-${reason}`}>{reason}</li>
                                ))}
                              </ul>
                            ) : null}
                            {mcq.duplicateMatch ? (
                              <div className="mb-2 rounded-xl border border-[var(--th-accent)] p-2 text-xs text-[var(--th-text)]">
                                <p>Matches existing stem: {mcq.duplicateMatch.stemEn}</p>
                                <div className="mt-2 flex gap-3">
                                  {(["skip", "update"] as DuplicateAction[]).map((action) => (
                                    <label key={action} className="inline-flex items-center gap-1">
                                      <input
                                        type="radio"
                                        name={`dup-${mcq.localId}`}
                                        checked={mcq.duplicateAction === action}
                                        onChange={() => updateMcqRow(mcq.localId, { duplicateAction: action })}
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
                                className={`mt-1 w-full rounded-xl p-2 text-sm ${fieldErrors.stemEn ? "border border-[var(--th-pop)]" : ""}`}
                                rows={2}
                                value={mcq.stemEn}
                                onChange={(e) => updateMcqRow(mcq.localId, { stemEn: e.target.value })}
                              />
                              {fieldErrors.stemEn ? <span className="text-[var(--th-warn)]">{fieldErrors.stemEn}</span> : null}
                            </label>
                            <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                              Stem UR
                              <textarea
                                dir="rtl"
                                className={`font-urdu mt-1 w-full rounded-xl p-2 text-sm ${fieldErrors.stemUr ? "border border-[var(--th-pop)]" : ""}`}
                                rows={2}
                                value={mcq.stemUr}
                                onChange={(e) => updateMcqRow(mcq.localId, { stemUr: e.target.value })}
                              />
                              {fieldErrors.stemUr ? <span className="text-[var(--th-warn)]">{fieldErrors.stemUr}</span> : null}
                            </label>

                            <div className="mt-2 grid gap-2 md:grid-cols-2">
                              {LETTERS.map((letter, index) => (
                                <label key={`en-${letter}`} className="text-xs text-[var(--th-text-2)]">
                                  Option {letter} EN
                                  <input
                                    className={`mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${fieldErrors.optionsEn ? "border border-[var(--th-pop)]" : ""}`}
                                    value={mcq.optionsEn[index]}
                                    onChange={(e) => {
                                      const optionsEn = [...mcq.optionsEn] as PdfMcqRow["optionsEn"];
                                      optionsEn[index] = e.target.value;
                                      updateMcqRow(mcq.localId, { optionsEn });
                                    }}
                                  />
                                </label>
                              ))}
                            </div>
                            {fieldErrors.optionsEn ? <p className="mt-1 text-xs text-[var(--th-warn)]">{fieldErrors.optionsEn}</p> : null}
                            <div className="mt-2 grid gap-2 md:grid-cols-2">
                              {LETTERS.map((letter, index) => (
                                <label key={`ur-${letter}`} className="text-xs text-[var(--th-text-2)]">
                                  Option {letter} UR
                                  <input
                                    dir="rtl"
                                    className={`font-urdu mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${fieldErrors.optionsUr ? "border border-[var(--th-pop)]" : ""}`}
                                    value={mcq.optionsUr[index]}
                                    onChange={(e) => {
                                      const optionsUr = [...mcq.optionsUr] as PdfMcqRow["optionsUr"];
                                      optionsUr[index] = e.target.value;
                                      updateMcqRow(mcq.localId, { optionsUr });
                                    }}
                                  />
                                </label>
                              ))}
                            </div>
                            {fieldErrors.optionsUr ? <p className="mt-1 text-xs text-[var(--th-warn)]">{fieldErrors.optionsUr}</p> : null}

                            <div className="mt-2 grid gap-2 md:grid-cols-3">
                              <label className="text-xs text-[var(--th-text-2)]">
                                Correct option
                                <select
                                  className={`mt-1 w-full rounded-xl px-2 py-1.5 ${fieldErrors.correctOptionIndex ? "border border-[var(--th-pop)]" : ""}`}
                                  value={mcq.correctOptionIndex ?? ""}
                                  onChange={(e) =>
                                    updateMcqRow(mcq.localId, {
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
                                {fieldErrors.correctOptionIndex ? <span className="text-[var(--th-warn)]">{fieldErrors.correctOptionIndex}</span> : null}
                              </label>
                              <label className="text-xs text-[var(--th-text-2)]">
                                Difficulty
                                <select
                                  className="mt-1 w-full rounded-xl px-2 py-1.5"
                                  value={mcq.difficulty}
                                  onChange={(e) => updateMcqRow(mcq.localId, { difficulty: e.target.value as PdfMcqRow["difficulty"] })}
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
                                  className={`mt-1 w-full rounded-xl px-2 py-1.5 ${fieldErrors.marks ? "border border-[var(--th-pop)]" : ""}`}
                                  value={mcq.marks}
                                  onChange={(e) => updateMcqRow(mcq.localId, { marks: Number(e.target.value) })}
                                />
                                {fieldErrors.marks ? <span className="text-[var(--th-warn)]">{fieldErrors.marks}</span> : null}
                              </label>
                            </div>
                            <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                              Smart Syllabus tag
                              <input
                                className={`mt-1 w-full rounded-xl px-2 py-1.5 text-sm ${fieldErrors.smartSyllabus ? "border border-[var(--th-pop)]" : ""}`}
                                value={mcq.smartSyllabus}
                                onChange={(e) => updateMcqRow(mcq.localId, { smartSyllabus: e.target.value })}
                              />
                            </label>
                            {fieldErrors.row ? <p className="mt-1 text-xs text-[var(--th-warn)]">{fieldErrors.row}</p> : null}
                          </div>
                        );
                      })
                    : visible.map(({ row, errors, invalid }) => {
                        const item = row as PdfSubjectiveRow;
                        const fieldErrors = errors as ReturnType<typeof validatePdfSubjectiveRow>;
                        return (
                          <div
                            key={item.localId}
                            className={`rounded-2xl border p-3 ${invalid ? "border-[var(--th-pop)] bg-[#fff8ee]" : "border-[var(--th-border)] bg-[var(--th-surface)]"}`}
                          >
                            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                              {item.needsReview ? <span className="rounded-full bg-[#fff4e5] px-2 py-1 text-[var(--th-warn)]">Needs review</span> : null}
                              {invalid ? <span className="rounded-full bg-[#ffe8e4] px-2 py-1 text-[var(--th-danger)]">Invalid</span> : null}
                              {item.duplicateMatch ? <span className="th-pop-pill px-2 py-1 text-xs">Duplicate of existing question</span> : null}
                              <button
                                type="button"
                                className="btn-ghost ml-auto px-2 py-1"
                                onClick={() =>
                                  updateActive({ subjectiveRows: active.subjectiveRows.filter((entry) => entry.localId !== item.localId) })
                                }
                              >
                                Delete Row
                              </button>
                            </div>
                            {item.reviewReasons.length ? (
                              <ul className="mb-2 list-disc pl-5 text-xs text-[var(--th-warn)]">
                                {item.reviewReasons.map((reason, reasonIndex) => (
                                  <li key={`${item.localId}-${reasonIndex}-${reason}`}>{reason}</li>
                                ))}
                              </ul>
                            ) : null}
                            {item.duplicateMatch ? (
                              <div className="mb-2 rounded-xl border border-[var(--th-accent)] p-2 text-xs text-[var(--th-text)]">
                                <p>Matches existing stem: {item.duplicateMatch.stemEn}</p>
                                <div className="mt-2 flex gap-3">
                                  {(["skip", "update"] as DuplicateAction[]).map((action) => (
                                    <label key={action} className="inline-flex items-center gap-1">
                                      <input
                                        type="radio"
                                        name={`dup-${item.localId}`}
                                        checked={item.duplicateAction === action}
                                        onChange={() => updateSubjectiveRow(item.localId, { duplicateAction: action })}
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
                                className={`mt-1 w-full rounded-xl p-2 text-sm ${fieldErrors.stemEn ? "border border-[var(--th-pop)]" : ""}`}
                                rows={2}
                                value={item.stemEn}
                                onChange={(e) => updateSubjectiveRow(item.localId, { stemEn: e.target.value })}
                              />
                            </label>
                            <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                              Stem UR
                              <textarea
                                dir="rtl"
                                className={`font-urdu mt-1 w-full rounded-xl p-2 text-sm ${fieldErrors.stemUr ? "border border-[var(--th-pop)]" : ""}`}
                                rows={2}
                                value={item.stemUr}
                                onChange={(e) => updateSubjectiveRow(item.localId, { stemUr: e.target.value })}
                              />
                            </label>
                            <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                              Answer / Key Points EN
                              <textarea
                                className="mt-1 w-full rounded-xl p-2 text-sm"
                                rows={2}
                                value={item.answerKeyEn}
                                onChange={(e) => updateSubjectiveRow(item.localId, { answerKeyEn: e.target.value })}
                              />
                            </label>
                            <label className="mt-2 block text-xs text-[var(--th-text-2)]">
                              Answer / Key Points UR
                              <textarea
                                dir="rtl"
                                className="font-urdu mt-1 w-full rounded-xl p-2 text-sm"
                                rows={2}
                                value={item.answerKeyUr}
                                onChange={(e) => updateSubjectiveRow(item.localId, { answerKeyUr: e.target.value })}
                              />
                            </label>
                            <div className="mt-2 grid gap-2 md:grid-cols-3">
                              <label className="text-xs text-[var(--th-text-2)]">
                                Difficulty
                                <select
                                  className="mt-1 w-full rounded-xl px-2 py-1.5"
                                  value={item.difficulty}
                                  onChange={(e) => updateSubjectiveRow(item.localId, { difficulty: e.target.value as PdfSubjectiveRow["difficulty"] })}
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
                                  className={`mt-1 w-full rounded-xl px-2 py-1.5 ${fieldErrors.marks ? "border border-[var(--th-pop)]" : ""}`}
                                  value={item.marks}
                                  onChange={(e) => updateSubjectiveRow(item.localId, { marks: Number(e.target.value) })}
                                />
                              </label>
                              <label className="text-xs text-[var(--th-text-2)]">
                                Smart Syllabus tag
                                <input
                                  className="mt-1 w-full rounded-xl px-2 py-1.5 text-sm"
                                  value={item.smartSyllabus}
                                  onChange={(e) => updateSubjectiveRow(item.localId, { smartSyllabus: e.target.value })}
                                />
                              </label>
                            </div>
                            {fieldErrors.row ? <p className="mt-1 text-xs text-[var(--th-warn)]">{fieldErrors.row}</p> : null}
                          </div>
                        );
                      })}

                  <button
                    type="button"
                    data-testid="save-file"
                    onClick={() => saveFile(active)}
                    disabled={busy || !fileMeta(active).valid || active.status === "saved"}
                    className="btn-emerald px-4 py-2 text-sm disabled:opacity-50"
                  >
                    Approve & Save
                  </button>
                  {!fileMeta(active).valid ? (
                    <p className="text-sm text-[var(--th-warn)]">Save stays blocked until invalid rows are fixed or deleted and a chapter is chosen.</p>
                  ) : null}
                </div>
              </div>
            </>
          ) : (
            <iframe
              key={active.pdfUrl}
              title="Queued PDF preview"
              src={`${active.pdfUrl}#view=FitH`}
              className="h-[420px] w-full rounded-xl border border-[var(--th-border)] bg-white"
            />
          )}
        </div>
      ) : null}
    </GlassCard3D>
  );
}
