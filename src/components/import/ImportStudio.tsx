"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type PointerEvent } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Image as ImageIcon,
  Lock,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { matchChapter, subjectSlugFromHeader } from "@/lib/chapter-match";
import { profileForSubject } from "@/lib/ingest/profiles";
import { SCANNED_PDF_MESSAGE, SCANNED_PDF_STATUS } from "@/lib/ingest/scanned";
import type { IngestParseResult, IngestQuestion } from "@/lib/ingest/types";
import type { CatalogCurriculum } from "@/lib/types";
import "@/app/(console)/import/import.css";

type Tab = "pdf" | "image";
type PageTab = "upload" | "history";
type Kind = "mcq" | "short" | "long";
type Filter = "needs_fix" | "ready" | "already_in_bank" | "all" | "skipped";
type FileState = "queued" | "reading" | "done" | "failed";

type QueueFile = {
  id: string;
  file: File;
  name: string;
  sizeLabel: string;
  curriculumId: string;
  gradeId: string;
  subjectId: string;
  chapterId: string;
  board: string;
  classLabel: string;
  subject: string;
  chapter: string;
  profile: string | null;
  state: FileState;
  progress: number;
  error: string;
  parse: IngestParseResult | null;
};

type ReviewRow = IngestQuestion & {
  fileId: string;
  skipped: boolean;
  saved: boolean;
  saveError?: string;
};

type SaveResult = {
  total: number;
  batchIds: string[];
  rows: { fileId: string; fileName: string; inserted: number; updated: number; skipped: number }[];
};

type HistoryBatch = {
  id: string;
  fileName: string;
  rowCount: number;
  createdAt: string;
  removedAt: string | null;
  subjectName: string;
  chapterName: string;
  chapterNumber: number;
  createdByName: string;
  status: string;
  blockedReason: string | null;
};

const LETTERS = ["A", "B", "C", "D"] as const;
const DRAFT_KEY = "miqyas-import-draft-v1";

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function sizeLabel(file: File) {
  const mb = file.size / (1024 * 1024);
  return `${mb >= 0.1 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}

function detected(file: QueueFile) {
  return Boolean(file.curriculumId && file.gradeId && file.subjectId && file.chapterId);
}

function chip(file: QueueFile) {
  if (!detected(file)) return "Choose class, subject and chapter";
  return `${file.board} · Class ${file.classLabel} · ${file.subject} · Ch ${file.chapter}`;
}

function bucketOf(row: ReviewRow) {
  if (row.skipped) return "skipped";
  return row.bucket;
}

export function ImportStudio() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [tab, setTab] = useState<Tab>("pdf");
  const [kind, setKind] = useState<Kind>("mcq");
  const [pageTab, setPageTab] = useState<PageTab>("upload");
  const [step, setStep] = useState(1);
  const [files, setFiles] = useState<QueueFile[]>([]);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("needs_fix");
  const [fileFilter, setFileFilter] = useState("all");
  const [limit, setLimit] = useState(40);
  const [selected, setSelected] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [boardTag, setBoardTag] = useState("");
  const [syllabus, setSyllabus] = useState("ptb-alp-2026");
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">("medium");
  const [marks, setMarks] = useState("1");
  const [answerKey, setAnswerKey] = useState<File | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [keyText, setKeyText] = useState("");
  const [message, setMessage] = useState("");
  const [readyBlock, setReadyBlock] = useState("");
  const [saveSummary, setSaveSummary] = useState("");
  const [result, setResult] = useState<SaveResult | null>(null);
  const [history, setHistory] = useState<HistoryBatch[]>([]);
  const [confirmUndo, setConfirmUndo] = useState<{ batchIds: string[]; label: string } | null>(null);
  const [confirmUpdate, setConfirmUpdate] = useState<number | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState("");
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [paste, setPaste] = useState("");
  const [imageCurriculumId, setImageCurriculumId] = useState("");
  const [imageGradeId, setImageGradeId] = useState("");
  const [imageSubjectId, setImageSubjectId] = useState("");
  const [imageChapterId, setImageChapterId] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  async function loadHistory() {
    const res = await fetch("/api/ingest/import-batches");
    if (!res.ok) return;
    const data = await res.json();
    setHistory(Array.isArray(data.batches) ? data.batches : []);
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  useEffect(() => {
    fetch("/api/catalog")
      .then((res) => res.json())
      .then((data) => {
        const next = (data.catalog ?? []) as CatalogCurriculum[];
        setCatalog(next);
        const curriculum = next.find((item) => item.slug === "ptb") ?? next[0];
        const grade = curriculum?.grades[0];
        const subject = grade?.subjects[0];
        const chapter = subject?.chapters[0];
        setImageCurriculumId(curriculum?.id ?? "");
        setImageGradeId(grade?.id ?? "");
        setImageSubjectId(subject?.id ?? "");
        setImageChapterId(chapter?.id ?? "");
      })
      .catch(() => setCatalog([]));
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as { rows?: ReviewRow[]; step?: number };
        if (draft.rows?.length) {
          setRows(draft.rows);
          setStep(draft.step && draft.step > 1 ? draft.step : 2);
        }
      }
    } catch {
      /* ignore broken drafts */
    }
  }, []);

  useEffect(() => {
    if (!rows.length) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ rows, step }));
  }, [rows, step]);

  const scoped = useMemo(
    () => rows.filter((row) => fileFilter === "all" || row.fileId === fileFilter),
    [rows, fileFilter],
  );
  const counts = useMemo(
    () => ({
      ready: scoped.filter((row) => bucketOf(row) === "ready").length,
      needs_fix: scoped.filter((row) => bucketOf(row) === "needs_fix").length,
      already_in_bank: scoped.filter((row) => bucketOf(row) === "already_in_bank").length,
      skipped: scoped.filter((row) => bucketOf(row) === "skipped").length,
    }),
    [scoped],
  );
  const pending = rows.filter((row) => row.bucket === "ready" && !row.saved && !row.skipped);
  const updates = rows.filter((row) => row.bucket === "already_in_bank" && row.duplicateAction === "update" && !row.saved);
  const totalFix = rows.filter((row) => bucketOf(row) === "needs_fix").length;
  const totalSkipped = rows.filter((row) => bucketOf(row) === "already_in_bank" || bucketOf(row) === "skipped").length;
  const visibleAll = scoped.filter((row) => filter === "all" || bucketOf(row) === filter);
  const visible = visibleAll.slice(0, limit);
  const current = rows.find((row) => row.localId === openId) ?? null;
  const eligible = files.filter(detected);
  const destination = (() => {
    const labels = [...new Set(files.filter(detected).map((file) => `Class ${file.classLabel} ${file.subject}`))];
    return labels.length === 1 ? labels[0] : labels.length > 1 ? "selected subjects" : "the question bank";
  })();

  function resolveCatalog(headerText: string, filename: string, chapterNumber: number | null) {
    const subjectSlug = subjectSlugFromHeader(headerText);
    const curriculum = catalog.find((item) => item.slug === "ptb") ?? catalog[0];
    const grade =
      curriculum?.grades.find((item) => item.slug === "9" || item.nameEn.includes("9")) ?? curriculum?.grades[0];
    const subject = grade?.subjects.find((item) => item.slug === subjectSlug) ?? null;
    const match = subject
      ? matchChapter({ filename, headerText, chapters: subject.chapters })
      : { chapterId: null, needsReview: true };
    const chapter = subject?.chapters.find((item) => item.id === match.chapterId) ??
      subject?.chapters.find((item) => item.sortOrder === chapterNumber) ??
      null;
    return {
      curriculumId: curriculum?.id ?? "",
      gradeId: grade?.id ?? "",
      subjectId: subject?.id ?? "",
      chapterId: chapter?.id ?? "",
      board: curriculum?.slug === "ptb" ? "PTB" : curriculum?.nameEn ?? "",
      classLabel: grade?.slug ?? "",
      subject: subject?.nameEn ?? "",
      chapter: String(chapter?.sortOrder ?? chapterNumber ?? ""),
    };
  }

  async function addPdfFiles(list: File[]) {
    const next: QueueFile[] = [];
    for (const file of list) {
      const id = `${file.name}-${file.size}-${file.lastModified}`;
      let mapped = resolveCatalog("", file.name, null);
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        next.push({
          id,
          file,
          name: file.name,
          sizeLabel: sizeLabel(file),
          ...mapped,
          profile: null,
          state: "failed",
          progress: 0,
          error: "Not a PDF",
          parse: null,
        });
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        next.push({
          id,
          file,
          name: file.name,
          sizeLabel: sizeLabel(file),
          ...mapped,
          profile: null,
          state: "failed",
          progress: 0,
          error: "Bigger than 20 MB",
          parse: null,
        });
        continue;
      }
      let profile: string | null = null;
      try {
        const form = new FormData();
        form.set("file", file);
        const res = await fetch("/api/ingest/engine/detect", { method: "POST", body: form });
        const data = await res.json();
        if (data.status === SCANNED_PDF_STATUS) {
          next.push({
            id,
            file,
            name: file.name,
            sizeLabel: sizeLabel(file),
            ...mapped,
            profile,
            state: "failed",
            progress: 0,
            error: data.message || SCANNED_PDF_MESSAGE,
            parse: null,
          });
          continue;
        }
        if (res.ok) {
          profile = data.profile ?? null;
          mapped = resolveCatalog(data.headerText ?? "", file.name, data.chapterNumber ?? null);
        }
      } catch {
        mapped = resolveCatalog("", file.name, null);
      }
      next.push({
        id,
        file,
        name: file.name,
        sizeLabel: sizeLabel(file),
        ...mapped,
        profile,
        state: "queued",
        progress: 0,
        error: "",
        parse: null,
      });
    }
    setFiles((prev) => {
      const ids = new Set(prev.map((item) => item.id));
      return [...prev, ...next.filter((item) => !ids.has(item.id))];
    });
    setStep(1);
    setResult(null);
  }

  function patchFile(id: string, patch: Partial<QueueFile>) {
    setFiles((prev) => prev.map((file) => (file.id === id ? { ...file, ...patch } : file)));
  }

  function applyCatalogPatch(id: string, field: "curriculumId" | "gradeId" | "subjectId" | "chapterId", value: string) {
    setFiles((prev) =>
      prev.map((file) => {
        if (file.id !== id) return file;
        const curriculum = catalog.find((item) => item.id === (field === "curriculumId" ? value : file.curriculumId));
        const grade = curriculum?.grades.find((item) => item.id === (field === "gradeId" ? value : file.gradeId)) ?? curriculum?.grades[0];
        const subject =
          grade?.subjects.find((item) => item.id === (field === "subjectId" ? value : file.subjectId)) ?? grade?.subjects[0];
        const chapter =
          subject?.chapters.find((item) => item.id === (field === "chapterId" ? value : file.chapterId)) ?? subject?.chapters[0];
        return {
          ...file,
          curriculumId: curriculum?.id ?? "",
          gradeId: grade?.id ?? "",
          subjectId: subject?.id ?? "",
          chapterId: chapter?.id ?? "",
          board: curriculum?.slug === "ptb" ? "PTB" : curriculum?.nameEn ?? "",
          classLabel: grade?.slug ?? "",
          subject: subject?.nameEn ?? "",
          chapter: String(chapter?.sortOrder ?? ""),
          profile: profileForSubject(subject?.slug) ?? file.profile,
        };
      }),
    );
  }

  async function readFiles() {
    if (!eligible.length || busy) return;
    setBusy(true);
    setMessage("");
    const collected: ReviewRow[] = [];
    for (const item of eligible) {
      patchFile(item.id, { state: "reading", progress: 20, error: "" });
      try {
        if (kind === "mcq") {
          const form = new FormData();
          form.set("file", item.file);
          const subject = catalog
            .flatMap((curriculum) => curriculum.grades)
            .flatMap((grade) => grade.subjects)
            .find((entry) => entry.id === item.subjectId);
          const profile = item.profile || profileForSubject(subject?.slug);
          if (profile) form.set("profile", profile);
          form.set("subjectId", item.subjectId);
          form.set("chapterId", item.chapterId);
          if (answerKey) form.set("answerKey", answerKey);
          const res = await fetch("/api/ingest/engine/parse", { method: "POST", body: form });
          const data = (await res.json()) as IngestParseResult & { error?: string; status?: string; message?: string };
          if (data.status === SCANNED_PDF_STATUS) throw new Error(data.message || SCANNED_PDF_MESSAGE);
          if (!res.ok) throw new Error(data.error || "Could not read this PDF.");
          if (!data.questions?.length) throw new Error(SCANNED_PDF_MESSAGE);
          patchFile(item.id, { state: "done", progress: 100, parse: data });
          for (const question of data.questions) {
            collected.push({
              ...question,
              localId: `${item.id}-${question.localId}`,
              fileId: item.id,
              skipped: false,
              saved: false,
              difficulty,
              marks: Number(marks) || 1,
            });
          }
        } else {
          const form = new FormData();
          form.set("file", item.file);
          form.set("curriculumId", item.curriculumId);
          form.set("gradeId", item.gradeId);
          form.set("subjectId", item.subjectId);
          form.set("chapterId", item.chapterId);
          form.set("questionType", kind);
          const res = await fetch("/api/ingest/pdf-subjective/parse", { method: "POST", body: form });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Could not read this PDF.");
          patchFile(item.id, { state: "done", progress: 100 });
          for (const [index, question] of (data.rows ?? []).entries()) {
            collected.push({
              localId: `${item.id}-s-${index + 1}`,
              number: index + 1,
              stemEn: question.stemEn ?? "",
              stemUr: question.stemUr ?? "",
              optionsEn: ["", "", "", ""],
              optionsUr: ["", "", "", ""],
              correctOptionIndex: null,
              answer: "",
              difficulty,
              marks: Number(question.marks ?? marks) || 1,
              page: 1,
              bbox: null,
              glyphs: { superscript: false, subscript: false, times: false, sqrt: false, logBase: false },
              confidence: question.needsReview ? 70 : 100,
              bucket: question.needsReview ? "needs_fix" : "ready",
              reasons: question.reviewReasons ?? [],
              extractorReasons: [],
              duplicateMatch: question.duplicateMatch ?? null,
              duplicateAction: "skip",
              cropUrl: null,
              fileId: item.id,
              skipped: false,
              saved: false,
            });
          }
        }
      } catch (error) {
        patchFile(item.id, {
          state: "failed",
          progress: 0,
          error: error instanceof Error ? error.message : "Failed",
        });
      }
    }
    setRows(collected);
    setBusy(false);
    setFilter("needs_fix");
    if (!collected.length) {
      setStep(1);
      return;
    }
    setStep(2);
  }

  async function recheckRow(row: ReviewRow, contentOnly = false) {
    const file = files.find((item) => item.id === row.fileId);
    const res = await fetch("/api/ingest/engine/gates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questions: [contentOnly ? { ...row, extractorReasons: [] } : row],
        subjectId: file?.subjectId ?? "",
        chapterId: file?.chapterId ?? "",
        contentOnly,
      }),
    });
    if (!res.ok) return row;
    const data = await res.json();
    const next = data.questions?.[0] as IngestQuestion | undefined;
    if (!next) return row;
    return {
      ...row,
      ...next,
      localId: row.localId,
      fileId: row.fileId,
      page: row.page,
      bbox: row.bbox,
      cropUrl: row.cropUrl,
      skipped: row.skipped,
      saved: row.saved,
      duplicateAction: row.duplicateAction,
      bucket: next.duplicateMatch || row.bucket === "already_in_bank" ? "already_in_bank" : next.bucket,
    };
  }

  async function patchRow(id: string, patch: Partial<ReviewRow>) {
    const currentRow = rows.find((row) => row.localId + row.fileId === id || row.localId === id);
    if (!currentRow) return;
    const contentEdit = ["stemEn", "stemUr", "optionsEn", "optionsUr", "correctOptionIndex", "answer"].some((key) => key in patch);
    const checked = await recheckRow(
      {
        ...currentRow,
        ...patch,
        fileId: currentRow.fileId,
        skipped: currentRow.skipped,
        saved: currentRow.saved,
        extractorReasons: contentEdit ? [] : currentRow.extractorReasons,
      },
      contentEdit,
    );
    setReadyBlock("");
    setRows((prev) => prev.map((row) => (row.localId === currentRow.localId && row.fileId === currentRow.fileId ? checked : row)));
  }

  function markReady(id: string) {
    const row = rows.find((item) => item.localId === id || item.localId + item.fileId === id);
    if (!row) return;
    if (row.bucket === "already_in_bank" && row.duplicateAction !== "update") {
      setReadyBlock("This question is already in your bank.");
      return;
    }
    if (row.reasons.length) {
      setReadyBlock(row.reasons[0] ?? "This question still needs a fix.");
      return;
    }
    setReadyBlock("");
    setRows((prev) =>
      prev.map((item) =>
        item.localId === row.localId && item.fileId === row.fileId ? { ...item, bucket: "ready", skipped: false } : item,
      ),
    );
  }

  async function saveApproved() {
    if (!pending.length && !updates.length) return;
    setBusy(true);
    const groups = new Map<string, QueueFile[]>();
    for (const file of files.filter(detected)) {
      const key = `${file.curriculumId}|${file.gradeId}|${file.subjectId}`;
      groups.set(key, [...(groups.get(key) ?? []), file]);
    }
    const saveRows: SaveResult["rows"] = [];
    const batchIds: string[] = [];
    const failed: { localId: string; error: string }[] = [];
    setSaveSummary("");
    try {
      for (const group of groups.values()) {
        const first = group[0];
        if (!first) continue;
        const endpoint = kind === "mcq" ? "/api/ingest/pdf-mcq/save-batch" : "/api/ingest/pdf-subjective/save-batch";
        const payload = {
          curriculumId: first.curriculumId,
          gradeId: first.gradeId,
          subjectId: first.subjectId,
          boardTag: boardTag || first.board,
          questionType: kind,
          files: group.map((file) => ({
            fileName: file.name,
            chapterId: file.chapterId,
            rows: rows
              .filter((row) => row.fileId === file.id && !row.skipped && !row.saved)
              .filter((row) => row.bucket === "ready" || (row.bucket === "already_in_bank" && row.duplicateAction === "update"))
              .map((row) => ({
                localId: row.localId,
                number: row.number,
                stemEn: row.stemEn,
                stemUr: row.stemUr,
                optionsEn: row.optionsEn,
                optionsUr: row.optionsUr,
                correctOptionIndex: row.correctOptionIndex,
                difficulty: row.difficulty,
                marks: row.marks,
                smartSyllabus: syllabus,
                duplicateAction: row.duplicateAction,
                needsReview: false,
                reviewReasons: [],
              })),
          })).filter((file) => file.rows.length),
        };
        if (!payload.files.length) continue;
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Save failed.");
        for (const item of data.rowErrors ?? []) {
          failed.push({ localId: String(item.localId ?? ""), error: String(item.error ?? "This question still needs a fix.") });
        }
        for (const item of data.perFile ?? []) {
          const file = group.find((entry) => entry.name === item.fileName);
          if (item.batchId) batchIds.push(String(item.batchId));
          saveRows.push({
            fileId: file?.id ?? item.fileName,
            fileName: item.fileName,
            inserted: item.inserted ?? 0,
            updated: item.updated ?? 0,
            skipped: item.skipped ?? 0,
          });
        }
      }
      const failedIds = new Set(failed.map((item) => item.localId));
      const savedCount = saveRows.reduce((sum, row) => sum + row.inserted + row.updated, 0);
      setRows((prev) =>
        prev.map((row) => {
          const fail = failed.find((item) => item.localId === row.localId);
          if (fail) return { ...row, saved: false, saveError: fail.error, bucket: "ready" };
          if ((row.bucket === "ready" || row.duplicateAction === "update") && !failedIds.has(row.localId)) {
            return { ...row, saved: true, saveError: "" };
          }
          return row;
        }),
      );
      setSaveSummary(failed.length ? `Saved ${savedCount} · ${failed.length} need attention` : `Saved ${savedCount} · Undo`);
      void loadHistory();
      if (!failed.length) {
        setResult({
          total: savedCount,
          batchIds,
          rows: saveRows,
        });
      } else {
        setResult(null);
      }
      setStep(3);
    } catch (error) {
      const text = error instanceof Error ? error.message : "Save failed.";
      setMessage(text);
      setSaveSummary(text);
    } finally {
      setBusy(false);
    }
  }

  async function undoBatches(batchIds: string[]) {
    setUndoBusy(true);
    setUndoError("");
    try {
      for (const batchId of batchIds) {
        const res = await fetch(`/api/ingest/import-batches/${batchId}/undo`, { method: "POST" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "The import could not be undone.");
      }
      setConfirmUndo(null);
      setResult(null);
      setSaveSummary("Import removed");
      await loadHistory();
    } catch (error) {
      setUndoError(error instanceof Error ? error.message : "The import could not be undone.");
    } finally {
      setUndoBusy(false);
    }
  }

  function switchTab(next: Tab) {
    setTab(next);
    setStep(1);
    setRows([]);
    setResult(null);
    setMessage("");
    setSelected([]);
    setOpenId(null);
    setFileFilter("all");
  }

  function applyImageCatalog(field: "curriculumId" | "gradeId" | "subjectId" | "chapterId", value: string) {
    const curriculum = catalog.find((item) => item.id === (field === "curriculumId" ? value : imageCurriculumId));
    const grade = curriculum?.grades.find((item) => item.id === (field === "gradeId" ? value : imageGradeId)) ?? curriculum?.grades[0];
    const subject =
      grade?.subjects.find((item) => item.id === (field === "subjectId" ? value : imageSubjectId)) ?? grade?.subjects[0];
    const chapter =
      subject?.chapters.find((item) => item.id === (field === "chapterId" ? value : imageChapterId)) ?? subject?.chapters[0];
    setImageCurriculumId(curriculum?.id ?? "");
    setImageGradeId(grade?.id ?? "");
    setImageSubjectId(subject?.id ?? "");
    setImageChapterId(chapter?.id ?? "");
  }

  async function extractImage() {
    if (!paste.trim()) {
      setMessage(imagePreview ? "Type or paste the questions from this image." : "Paste question text before reading.");
      return;
    }
    const curriculum = catalog.find((item) => item.id === imageCurriculumId);
    const grade = curriculum?.grades.find((item) => item.id === imageGradeId);
    const subject = grade?.subjects.find((item) => item.id === imageSubjectId);
    const chapter = subject?.chapters.find((item) => item.id === imageChapterId);
    if (!curriculum || !grade || !subject || !chapter) {
      setMessage("Choose class, subject and chapter before reading.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/ingest/engine/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: paste,
          fileName: imageFile?.name || "pasted-text",
          profile: profileForSubject(subject.slug),
          subjectSlug: subject.slug,
          subjectId: subject.id,
          chapterId: chapter.id,
        }),
      });
      const data = (await res.json()) as IngestParseResult & { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not read the pasted questions.");
      const source = imageFile ?? new File([paste], "pasted-text.txt", { type: "text/plain" });
      const fileId = `text-${data.fileHash}`;
      setFiles([
        {
          id: fileId,
          file: source,
          name: source.name,
          sizeLabel: sizeLabel(source),
          curriculumId: curriculum.id,
          gradeId: grade.id,
          subjectId: subject.id,
          chapterId: chapter.id,
          board: curriculum.slug === "ptb" ? "PTB" : curriculum.nameEn,
          classLabel: grade.slug,
          subject: subject.nameEn,
          chapter: String(chapter.sortOrder ?? ""),
          profile: data.profile,
          state: "done",
          progress: 100,
          error: "",
          parse: data,
        },
      ]);
      setRows(
        data.questions.map((question) => ({
          ...question,
          localId: `${fileId}-${question.localId}`,
          fileId,
          skipped: false,
          saved: false,
          difficulty,
          marks: Number(marks) || 1,
        })),
      );
      setStep(2);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read the pasted questions.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!current) return;
      if (event.key === "j" || event.key === "J") {
        const index = visibleAll.findIndex((row) => row.localId === current.localId);
        const next = visibleAll[index + 1];
        if (next) setOpenId(next.localId);
      }
      if (event.key === "k" || event.key === "K") {
        const index = visibleAll.findIndex((row) => row.localId === current.localId);
        const next = visibleAll[index - 1];
        if (next) setOpenId(next.localId);
      }
      if (kind === "mcq" && ["1", "2", "3", "4"].includes(event.key)) {
        void patchRow(current.localId, { correctOptionIndex: Number(event.key) - 1, answer: LETTERS[Number(event.key) - 1] });
      }
      if (event.key === "Enter") markReady(current.localId);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function onTilt(event: PointerEvent<HTMLDivElement>) {
    if (reducedMotion()) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    setTilt({ rx: (0.5 - y) * 8, ry: (x - 0.5) * 10 });
  }

  const stepProgress = step <= 1 ? 0 : step === 2 ? 0.5 : 1;
  const parsed = rows.length > 0;

  return (
    <div className="mq-import" data-dev={process.env.NODE_ENV === "development" ? "true" : undefined}>
      <div className="wrap">
        <div className="heading">
          <div>
            <h1>Import questions</h1>
            <p>Bring your papers into the question bank. You check everything before it saves.</p>
          </div>
        </div>

        <div
          className="pagetabs"
          role="tablist"
          aria-label="Import pages"
          onKeyDown={(event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
            event.preventDefault();
            setPageTab((current) => (current === "upload" ? "history" : "upload"));
          }}
        >
          <button
            role="tab"
            id="import-tab-upload"
            aria-controls="import-panel-upload"
            aria-selected={pageTab === "upload"}
            tabIndex={pageTab === "upload" ? 0 : -1}
            type="button"
            onClick={() => setPageTab("upload")}
          >
            Upload
          </button>
          <button
            role="tab"
            id="import-tab-history"
            aria-controls="import-panel-history"
            aria-selected={pageTab === "history"}
            tabIndex={pageTab === "history" ? 0 : -1}
            type="button"
            onClick={() => setPageTab("history")}
          >
            History ({history.length})
          </button>
        </div>

        {pageTab === "history" ? (
          <section className="history" id="import-panel-history" role="tabpanel" aria-labelledby="import-tab-history">
            <div className="sectionhead">
              <div>
                <h2>Import history</h2>
                <p className="sub">Each save is a batch. Remove takes back only the questions that batch inserted.</p>
              </div>
            </div>
            {history.length ? (
              <>
                <div className="surface historydesktop">
                  <table className="historytable">
                    <thead>
                      <tr>
                        <th>File</th>
                        <th>Subject · Chapter</th>
                        <th>Rows</th>
                        <th>Who</th>
                        <th>When</th>
                        <th>Status</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((batch) => (
                        <tr key={batch.id}>
                          <td>{batch.fileName}</td>
                          <td>
                            {batch.subjectName} · Ch {batch.chapterNumber || batch.chapterName}
                          </td>
                          <td>{batch.rowCount}</td>
                          <td>{batch.createdByName}</td>
                          <td>{new Date(batch.createdAt).toLocaleString()}</td>
                          <td>
                            {batch.status}
                            {batch.blockedReason ? <small className="historyreason">{batch.blockedReason}</small> : null}
                          </td>
                          <td>
                            {batch.removedAt ? null : (
                              <button
                                className="btn ghost small"
                                type="button"
                                disabled={Boolean(batch.blockedReason) || undoBusy}
                                onClick={() => setConfirmUndo({ batchIds: [batch.id], label: batch.fileName })}
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="historycards">
                  {history.map((batch) => (
                    <article className="historycard" key={batch.id}>
                      <p><span>File</span>{batch.fileName}</p>
                      <p><span>Subject · Chapter</span>{batch.subjectName} · Ch {batch.chapterNumber || batch.chapterName}</p>
                      <p><span>Rows</span>{batch.rowCount}</p>
                      <p><span>Who</span>{batch.createdByName}</p>
                      <p><span>When</span>{new Date(batch.createdAt).toLocaleString()}</p>
                      <p>
                        <span>Status</span>
                        {batch.status}
                        {batch.blockedReason ? <small className="historyreason">{batch.blockedReason}</small> : null}
                      </p>
                      {batch.removedAt ? null : (
                        <button
                          className="btn ghost small"
                          type="button"
                          disabled={Boolean(batch.blockedReason) || undoBusy}
                          onClick={() => setConfirmUndo({ batchIds: [batch.id], label: batch.fileName })}
                        >
                          Remove
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              </>
            ) : (
              <p className="sub">No imports saved yet.</p>
            )}
          </section>
        ) : (
        <div id="import-panel-upload" role="tabpanel" aria-labelledby="import-tab-upload">
        <div className="tabs" role="tablist" aria-label="Import source">
          <button role="tab" aria-selected={tab === "pdf"} onClick={() => switchTab("pdf")}>
            <FileText size={16} /> PDF
          </button>
          <button role="tab" aria-selected={tab === "image"} onClick={() => switchTab("image")}>
            <ImageIcon size={16} /> Image or text
          </button>
        </div>

        <div className="stepper-wrap">
        <div aria-hidden="true" className="steptrack">
          <div className="stepfill" style={{ ["--step-progress" as string]: String(stepProgress) }} />
        </div>
        <ol className="stepper" aria-label="Import steps">
          {["Upload", "Check", "Save"].map((name, index) => {
            const n = index + 1;
            const done = step > n || (n === 3 && Boolean(result));
            return (
              <li key={name}>
                <button className={`stepbtn ${step === n ? "active" : ""} ${done ? "complete" : ""}`} onClick={() => parsed || n === 1 ? setStep(n) : undefined}>
                  <span className="stepnum">{done ? <Check size={16} /> : n}</span>
                  <span className="steptext">{name}</span>
                </button>
              </li>
            );
          })}
        </ol>
        </div>

        <input
          ref={inputRef}
          className="hidden"
          type="file"
          hidden
          multiple
          accept=".pdf,application/pdf"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            void addPdfFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <input
          ref={keyRef}
          type="file"
          hidden
          accept=".pdf,application/pdf"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setAnswerKey(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
        <input
          ref={imageRef}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setImageFile(file);
            const reader = new FileReader();
            reader.onload = () => setImagePreview(String(reader.result));
            reader.readAsDataURL(file);
          }}
        />

        {step === 1 && tab === "pdf" && (
          <section className="view" aria-label="Upload">
            <div className="sectionhead">
              <div>
                <h2>Upload your papers</h2>
                <p className="sub">We’ll find the class, subject and chapter in each PDF.</p>
              </div>
              <div className="segment" role="group" aria-label="Question type">
                {(["mcq", "short", "long"] as Kind[]).map((item) => (
                  <button key={item} aria-pressed={kind === item} onClick={() => setKind(item)}>
                    {item === "mcq" ? "MCQ" : item === "short" ? "Short" : "Long"}
                  </button>
                ))}
              </div>
            </div>

            <div
              className={`drop ${dragging ? "drag" : ""} ${files.length ? "compact" : ""}`}
              onPointerMove={onTilt}
              onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
              onDragOver={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event: DragEvent<HTMLDivElement>) => {
                event.preventDefault();
                setDragging(false);
                void addPdfFiles(Array.from(event.dataTransfer.files));
              }}
            >
              <div className="dropcopy">
                <div className="uploadicon">
                  <Upload size={24} />
                </div>
                <h3>{dragging ? "Release to add your files" : "Drop PDFs here or browse"}</h3>
                <p>Up to 20 MB each · many files at once</p>
                <div className="dropactions">
                  <button className="btn" type="button" onClick={() => inputRef.current?.click()}>
                    <Upload size={16} /> Browse PDFs
                  </button>
                </div>
                <div className="privacy">
                  <Lock size={14} /> Nothing is saved until you approve it.
                </div>
              </div>
              <div className="scene" aria-hidden="true">
                <div className="pedestal" />
                <div className="shadowfloor" />
                <div className="tilt" style={{ ["--rx" as string]: `${tilt.rx}deg`, ["--ry" as string]: `${tilt.ry}deg` }}>
                  <div className="lift">
                    <div className="sheet back">{[0, 1, 2, 3, 4, 5].map((i) => <div className="lineback" key={i} />)}</div>
                    <div className="sheet middle">{[0, 1, 2, 3, 4, 5].map((i) => <div className="lineback" key={i} />)}</div>
                    <div className="sheet front">
                      <div className="pdfhead">
                        <span style={{ fontSize: 10, fontWeight: 800 }}>Class 9 Mathematics</span>
                        <span className="pdftag">PDF</span>
                      </div>
                      <div style={{ fontSize: 8, color: "#455568", fontWeight: 600 }}>CHAPTER 2 · LOGARITHMS</div>
                      <div className="paperq">1. What is the value of 3² + 2?</div>
                      <div className="paperopts">
                        <span>A. 9</span>
                        <span className="picked">B. 11</span>
                        <span>C. 12</span>
                        <span>D. 15</span>
                      </div>
                      <div className="ur" style={{ fontSize: 11, marginTop: 8 }}>صحیح جواب کا انتخاب کریں</div>
                    </div>
                  </div>
                </div>
                <div className="floatlabel">
                  <span className="tick">
                    <Check size={14} />
                  </span>
                  English + Urdu
                </div>
              </div>
            </div>

            {files.length > 0 && (
              <div className="filesec">
                <div className="sectionhead">
                  <div>
                    <h2>
                      {files.length} {files.length === 1 ? "PDF" : "PDFs"} added
                    </h2>
                    <p className="sub">Select a file’s details to change where its questions go.</p>
                  </div>
                </div>
                <div className="surface">
                  {files.map((file) => {
                    const curriculum = catalog.find((item) => item.id === file.curriculumId);
                    const grade = curriculum?.grades.find((item) => item.id === file.gradeId);
                    const subject = grade?.subjects.find((item) => item.id === file.subjectId);
                    return (
                      <div className="filegroup" key={file.id}>
                        <div className="filerow">
                          <div className="fileicon">
                            <FileText size={20} />
                          </div>
                          <div>
                            <div className="filename">{file.name}</div>
                            <div className="meta">{file.sizeLabel}</div>
                          </div>
                          <div className="filedest">
                            <button className={`chip ${detected(file) ? "" : "bad"}`} type="button" onClick={() => setEditId(editId === file.id ? null : file.id)}>
                              {chip(file)} <ChevronDown size={14} />
                            </button>
                          </div>
                          <div className="file-status">
                            <div>
                              <strong>
                                {file.state === "done"
                                  ? `${file.parse?.summary.total ?? 0} questions`
                                  : file.state === "reading"
                                    ? "Reading…"
                                    : file.state === "failed"
                                      ? "Failed"
                                      : detected(file)
                                        ? "Queued"
                                        : "Needs details"}
                              </strong>
                              <small>{file.error || (detected(file) ? "Details detected" : "Will not be read")}</small>
                            </div>
                          </div>
                          <button className="iconbtn" aria-label={`Remove ${file.name}`} type="button" onClick={() => setFiles((prev) => prev.filter((item) => item.id !== file.id))}>
                            <X size={16} />
                          </button>
                        </div>
                        {editId === file.id && (
                          <div className="editor">
                            <div className="fields">
                              <label className="field">
                                Board
                                <select value={file.curriculumId} onChange={(event) => applyCatalogPatch(file.id, "curriculumId", event.target.value)}>
                                  {catalog.map((item) => (
                                    <option key={item.id} value={item.id}>
                                      {item.nameEn}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="field">
                                Class
                                <select value={file.gradeId} onChange={(event) => applyCatalogPatch(file.id, "gradeId", event.target.value)}>
                                  {(curriculum?.grades ?? []).map((item) => (
                                    <option key={item.id} value={item.id}>
                                      {item.nameEn}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="field">
                                Subject
                                <select value={file.subjectId} onChange={(event) => applyCatalogPatch(file.id, "subjectId", event.target.value)}>
                                  {(grade?.subjects ?? []).map((item) => (
                                    <option key={item.id} value={item.id}>
                                      {item.nameEn}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="field">
                                Chapter
                                <select value={file.chapterId} onChange={(event) => applyCatalogPatch(file.id, "chapterId", event.target.value)}>
                                  {(subject?.chapters ?? []).map((item) => (
                                    <option key={item.id} value={item.id}>
                                      {item.nameEn}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <details className="advanced">
              <summary>
                <SlidersHorizontal size={17} /> Advanced <span className="hint">Optional settings and answer key</span>
              </summary>
              <div className="advancedbody">
                <div className="fields">
                  <label className="field">
                    Board tag
                    <input className="control" value={boardTag} onChange={(event) => setBoardTag(event.target.value)} placeholder="Same as detected board" />
                  </label>
                  <label className="field">
                    Syllabus
                    <select value={syllabus} onChange={(event) => setSyllabus(event.target.value)}>
                      <option value="ptb-alp-2026">ALP 2026 syllabus</option>
                      <option value="ptb-pairing-2026">Pairing scheme 2026</option>
                    </select>
                  </label>
                  <label className="field">
                    Default difficulty
                    <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as "easy" | "medium" | "hard")}>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </label>
                  <label className="field">
                    Default marks
                    <input className="control" type="number" min={1} value={marks} onChange={(event) => setMarks(event.target.value)} />
                  </label>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <span>Answer key PDF (optional)</span>
                    <div className="inline">
                      <button className="btn small" type="button" onClick={() => keyRef.current?.click()}>
                        {answerKey ? "Change answer key" : "Attach answer key"}
                      </button>
                      {answerKey ? <span>{answerKey.name}</span> : <span className="meta">Adds answers to the questions in this import.</span>}
                    </div>
                  </div>
                </div>
              </div>
            </details>

            <div className="uploadfoot">
              <p className="sub" role="status">
                {busy
                  ? "Reading your files. Questions will open here when they’re ready."
                  : files.length
                    ? eligible.length < files.length
                      ? "Files without complete details will be left out."
                      : "Check the details, then read your files."
                    : "Add files to begin."}
              </p>
              <button className="btn primary" type="button" disabled={busy || !eligible.length} onClick={() => void readFiles()}>
                {busy ? "Reading…" : `Read ${eligible.length || ""} ${eligible.length === 1 ? "PDF" : "PDFs"}`}
                <ChevronRight size={16} />
              </button>
            </div>
          </section>
        )}

        {step === 1 && tab === "image" && (
          <section className="view" aria-label="Upload image or text">
            <div className="sectionhead">
              <div>
                <h2>Image or text</h2>
                <p className="sub">Upload a page image, then type or paste the questions from it. Nothing is read from the picture itself.</p>
              </div>
            </div>
            <div className="drop compact" onClick={() => imageRef.current?.click()}>
              <div className="dropcopy">
                <h3>Drop an image here or browse</h3>
                <p>PNG, JPG or WebP · up to 20 MB</p>
                <div className="dropactions">
                  <button className="btn" type="button">
                    Browse image
                  </button>
                </div>
              </div>
            </div>
            <div className="imagetext">
              <div className="surface imagepane">
                {imagePreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imagePreview} alt="Uploaded page" />
                ) : (
                  <p className="sub">The uploaded image will appear here.</p>
                )}
              </div>
              <div className="surface paste">
                <label htmlFor="paste-text">Type or paste the questions from this image</label>
                <textarea
                  id="paste-text"
                  rows={10}
                  value={paste}
                  onChange={(event) => setPaste(event.target.value)}
                  placeholder="Type or paste the questions from this image"
                />
              </div>
            </div>
            <div className="surface editor" style={{ marginTop: 16 }}>
              <div className="fields">
                <label className="field">
                  Board
                  <select value={imageCurriculumId} onChange={(event) => applyImageCatalog("curriculumId", event.target.value)}>
                    {catalog.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Class
                  <select value={imageGradeId} onChange={(event) => applyImageCatalog("gradeId", event.target.value)}>
                    {(catalog.find((item) => item.id === imageCurriculumId)?.grades ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Subject
                  <select value={imageSubjectId} onChange={(event) => applyImageCatalog("subjectId", event.target.value)}>
                    {(catalog.find((item) => item.id === imageCurriculumId)?.grades.find((item) => item.id === imageGradeId)?.subjects ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Chapter
                  <select value={imageChapterId} onChange={(event) => applyImageCatalog("chapterId", event.target.value)}>
                    {(catalog
                      .find((item) => item.id === imageCurriculumId)
                      ?.grades.find((item) => item.id === imageGradeId)
                      ?.subjects.find((item) => item.id === imageSubjectId)?.chapters ?? []).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            <div className="uploadfoot">
              <p className="sub">{message || "The same text parser and checks used for PDFs will open the Check step."}</p>
              <button className="btn primary" type="button" disabled={busy} onClick={() => void extractImage()}>
                {busy ? "Reading…" : "Read questions"}
              </button>
            </div>
          </section>
        )}

        {step === 2 && (tab === "pdf" || tab === "image") && (
          <section className="view" aria-label="Check questions">
            <div className="sectionhead">
              <div>
                <h2>Check your questions</h2>
                <p className="sub">
                  {scoped.length} questions · Start with the ones that need a fix.
                </p>
              </div>
              <button className="btn ghost small" type="button" onClick={() => setStep(1)}>
                <ChevronLeft size={15} /> Back to upload
              </button>
            </div>
            <div className="summary">
              {(
                [
                  ["ready", "Ready", "Will be added to your bank"],
                  ["needs_fix", "Needs fix", "Only these need your attention"],
                  ["already_in_bank", "Already in bank", "Skipped unless you update them"],
                ] as const
              ).map(([key, title, desc]) => (
                <button key={key} className={`stat ${key === "needs_fix" ? "fix" : key === "already_in_bank" ? "dup" : "ready"} ${filter === key ? "selected" : ""}`} type="button" onClick={() => setFilter(key)}>
                  <span className="stattop">
                    {title}
                    <span className="statmark">{key === "ready" ? <Check size={16} /> : key === "needs_fix" ? <AlertTriangle size={16} /> : <Copy size={16} />}</span>
                  </span>
                  <span className="statnum">{counts[key]}</span>
                  <span className="statdesc">{desc}</span>
                </button>
              ))}
            </div>
            <div className="surface">
              <div className="reviewtools">
                <div className="filters">
                  {(
                    [
                      ["needs_fix", "Needs fix"],
                      ["ready", "Ready"],
                      ["already_in_bank", "Already in bank"],
                      ["all", "All"],
                    ] as [Filter, string][]
                  ).map(([key, label]) => (
                    <button key={key} className="filter" aria-pressed={filter === key} type="button" onClick={() => setFilter(key)}>
                      {label}
                      <span className="fcount">{key === "all" ? scoped.length : counts[key]}</span>
                    </button>
                  ))}
                </div>
                <div className="toolright">
                  {files.length > 1 && (
                    <select aria-label="Show questions from file" value={fileFilter} onChange={(event) => setFileFilter(event.target.value)}>
                      <option value="all">All files</option>
                      {files.map((file) => (
                        <option key={file.id} value={file.id}>
                          {file.subject ? `${file.subject} · ${file.name}` : file.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button className="btn small" type="button" onClick={() => setKeyOpen((open) => !open)}>
                    Paste answer key
                  </button>
                </div>
              </div>
              {keyOpen && (
                <div className="panelinner">
                  <div className="inline">
                    <input className="control" value={keyText} onChange={(event) => setKeyText(event.target.value)} placeholder="3-C, 9-B, 15-A" />
                    <button
                      className="btn"
                      type="button"
                      onClick={() => {
                        const pairs = [...keyText.matchAll(/(\d+)\s*[-:.]?\s*([A-Da-d])/g)];
                        setRows((prev) =>
                          prev.map((row) => {
                            const hit = pairs.find((pair) => Number(pair[1]) === row.number);
                            if (!hit) return row;
                            const index = LETTERS.indexOf(hit[2].toUpperCase() as (typeof LETTERS)[number]);
                            return { ...row, correctOptionIndex: index, answer: LETTERS[index] ?? row.answer };
                          }),
                        );
                      }}
                    >
                      Apply answers
                    </button>
                  </div>
                </div>
              )}
              <div className="bulk">
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={visible.length > 0 && visible.every((row) => selected.includes(row.localId))}
                    onChange={(event) => setSelected(event.target.checked ? visible.map((row) => row.localId) : [])}
                  />
                  {selected.length ? `${selected.length} selected` : "Select shown questions"}
                </label>
                {selected.length > 0 ? (
                  <div className="inline">
                    <button className="btn small" type="button" onClick={() => selected.forEach(markReady)}>
                      Mark selected ready
                    </button>
                    <button
                      className="btn small"
                      type="button"
                      onClick={() => setRows((prev) => prev.map((row) => (selected.includes(row.localId) ? { ...row, skipped: true } : row)))}
                    >
                      Skip selected
                    </button>
                  </div>
                ) : filter === "already_in_bank" ? (
                  <div className="switchlabel">
                    <button
                      className="btn small"
                      type="button"
                      onClick={() => {
                        const existing = scoped.filter((row) => row.bucket === "already_in_bank");
                        const allUpdating = existing.length > 0 && existing.every((row) => row.duplicateAction === "update");
                        if (allUpdating) {
                          const ids = new Set(existing.map((row) => row.localId));
                          setRows((prev) => prev.map((row) => (ids.has(row.localId) ? { ...row, duplicateAction: "skip" } : row)));
                          return;
                        }
                        setConfirmUpdate(existing.length);
                      }}
                    >
                      {scoped.filter((row) => row.bucket === "already_in_bank").every((row) => row.duplicateAction === "update")
                        ? "Stop updating these"
                        : `Update ${scoped.filter((row) => row.bucket === "already_in_bank").length} existing`}
                    </button>
                  </div>
                ) : (
                  <span className="keys">Open a question to compare it with the original</span>
                )}
              </div>
              {visible.length ? (
                <div className="tablewrap">
                  <table className="questiontable">
                    <colgroup>
                      <col className="ccheck" />
                      <col className="cnum" />
                      <col className="cen" />
                      <col className="cur" />
                      <col className="cans" />
                      <col className="cconf" />
                      <col className="creason" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>
                          <span className="sr-only">Select</span>
                        </th>
                        <th>#</th>
                        <th>Question in English</th>
                        <th className="right">Urdu</th>
                        <th>Answer</th>
                        <th>Confidence</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((row) => (
                        <tr key={row.localId} className={selected.includes(row.localId) ? "checked" : ""} onClick={() => setOpenId(row.localId)}>
                          <td className="tdcheck" onClick={(event) => event.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selected.includes(row.localId)}
                              onChange={(event) =>
                                setSelected((prev) => (event.target.checked ? [...prev, row.localId] : prev.filter((id) => id !== row.localId)))
                              }
                            />
                          </td>
                          <td className="tdnum">{row.number}</td>
                          <td className="tden">
                            <button className="stem" type="button">
                              {row.stemEn || "—"}
                            </button>
                          </td>
                          <td className="tdur">
                            <span className="ur cellur" dir="rtl" lang="ur">
                              {row.stemUr}
                            </span>
                          </td>
                          <td className="tdans">
                            <span className="answer">{row.answer || "—"}</span>
                          </td>
                          <td className="tdconf">
                            {bucketOf(row) === "already_in_bank" ? null : (
                              <span className={`pill ${bucketOf(row) === "needs_fix" ? "fix" : bucketOf(row)}`}>
                                {row.confidence}%
                              </span>
                            )}
                          </td>
                          <td className="tdreason">
                            <span className={`reason ${bucketOf(row) === "needs_fix" ? "fix" : ""}`}>
                              {row.saveError ||
                                (row.skipped
                                  ? "Skipped"
                                  : row.bucket === "already_in_bank"
                                    ? row.duplicateAction === "update"
                                      ? "Will update"
                                      : "Exact match in bank"
                                    : row.reasons[0] || "Ready")}
                            </span>
                            {row.bucket === "already_in_bank" && !row.skipped ? (
                              <button
                                className="btn ghost small"
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setRows((prev) =>
                                    prev.map((item) =>
                                      item.localId === row.localId && item.fileId === row.fileId
                                        ? { ...item, duplicateAction: item.duplicateAction === "update" ? "skip" : "update" }
                                        : item,
                                    ),
                                  );
                                }}
                              >
                                {row.duplicateAction === "update" ? "Keep existing" : "Update this"}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="doneempty">
                  <h3>{filter === "needs_fix" ? "All questions are checked" : "Questions in this group have been moved"}</h3>
                  <p style={{ marginTop: 8 }}>Choose another group to continue reviewing.</p>
                </div>
              )}
              <div className="tablefoot">
                <span>
                  Showing {visible.length} of {visibleAll.length}
                </span>
                <div className="inline">
                  {visible.length < visibleAll.length && (
                    <button className="btn small" type="button" onClick={() => setLimit((value) => value + 20)}>
                      Show more questions
                    </button>
                  )}
                  <span className="keys">
                    <kbd>J</kbd>
                    <kbd>K</kbd> next / previous <kbd>1</kbd>–<kbd>4</kbd> set answer
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="view" aria-label="Save questions">
            {result ? (
              <div className="success" style={{ maxWidth: 880, margin: "0 auto" }}>
                <div className="successhero">
                  <div className="successicon">
                    <Check size={38} />
                  </div>
                  <h2>
                    {result.total} {result.total === 1 ? "question" : "questions"} saved to your bank
                  </h2>
                  <p>Only the questions you approved were written.</p>
                  {result.batchIds.length ? (
                    <p className="undosummary">
                      Saved {result.total} ·{" "}
                      <button
                        className="btn ghost small"
                        type="button"
                        onClick={() => setConfirmUndo({ batchIds: result.batchIds, label: "this import" })}
                      >
                        Undo
                      </button>
                    </p>
                  ) : null}
                  <div className="successactions">
                    <Link className="btn primary" href="/bank">
                      View in bank
                    </Link>
                    <button
                      className="btn"
                      type="button"
                      onClick={() => {
                        setFiles([]);
                        setRows([]);
                        setResult(null);
                        setStep(1);
                        localStorage.removeItem(DRAFT_KEY);
                      }}
                    >
                      Import more questions
                    </button>
                  </div>
                </div>
                <table className="resulttable">
                  <thead>
                    <tr>
                      <th>File</th>
                      <th>Inserted</th>
                      <th>Updated</th>
                      <th>Skipped</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row) => (
                      <tr key={row.fileId}>
                        <td>{row.fileName}</td>
                        <td className="resultnum">{row.inserted}</td>
                        <td className="resultnum">{row.updated}</td>
                        <td className="resultnum">{row.skipped}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="draftnote">
                  {totalFix > 0 ? (
                    <div>
                      <strong>{totalFix} questions kept as a draft.</strong> They haven’t been added to your bank.{" "}
                      <button className="btn ghost small" type="button" onClick={() => setStep(2)}>
                        Continue fixing
                      </button>
                    </div>
                  ) : (
                    "All reviewed questions have been handled. There are no drafts left."
                  )}
                </div>
              </div>
            ) : (
              <div style={{ maxWidth: 880, margin: "0 auto" }}>
                <div className="sectionhead">
                  <div>
                    <h2>Save approved questions</h2>
                    <p className="sub">Only ready questions and the existing questions you chose to update will be saved.</p>
                    {saveSummary ? <p className="error">{saveSummary}</p> : null}
                    {rows.filter((row) => row.saveError).map((row) => (
                      <p className="error" key={`${row.fileId}-${row.localId}`}>
                        Question {row.number}: {row.saveError}
                      </p>
                    ))}
                  </div>
                </div>
                <div className="summary">
                  <div className="stat ready">
                    <span className="stattop">Ready</span>
                    <span className="statnum">{pending.length}</span>
                    <span className="statdesc">New questions</span>
                  </div>
                  <div className="stat fix">
                    <span className="stattop">Needs fix</span>
                    <span className="statnum">{totalFix}</span>
                    <span className="statdesc">Kept as a draft</span>
                  </div>
                  <div className="stat dup">
                    <span className="stattop">Already in bank</span>
                    <span className="statnum">{rows.filter((row) => row.bucket === "already_in_bank").length}</span>
                    <span className="statdesc">{updates.length ? `${updates.length} will be updated` : "Will be skipped"}</span>
                  </div>
                </div>
                <div className="surface savebody">
                  {files.map((file) => (
                    <div className="saverow" key={file.id}>
                      <div>
                        <h3>{file.name}</h3>
                        <p className="sub">{chip(file)}</p>
                      </div>
                      <span className="pill ready">{rows.filter((row) => row.fileId === file.id && row.bucket === "ready").length} ready</span>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 16 }}>
                  <button className="btn ghost" type="button" onClick={() => setStep(2)}>
                    Back to check
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
        </div>
        )}
      </div>

      {pageTab === "upload" && rows.length > 0 ? (
      <div className="actionbar">
        <div className="barinner">
          <div className="barinfo">
            {!parsed ? (
              <>
                <Lock size={15} />
                <span>Read your files to review questions before saving.</span>
              </>
            ) : (
              <>
                <span>
                  {saveSummary || `${totalFix} need fix · ${totalSkipped} skipped`}
                </span>
                {result?.batchIds.length ? (
                  <button
                    className="btn ghost small"
                    type="button"
                    onClick={() => setConfirmUndo({ batchIds: result.batchIds, label: "this import" })}
                  >
                    Undo
                  </button>
                ) : null}
              </>
            )}
          </div>
          {result ? (
            <button className="btn" type="button" onClick={() => setStep(1)}>
              Start new import
            </button>
          ) : (
            <button
              className={`btn ${step === 1 ? "" : "primary"}`}
              type="button"
              disabled={!parsed || busy || (!pending.length && !updates.length)}
              onClick={() => {
                if (step < 3) setStep(3);
                else void saveApproved();
              }}
            >
              {pending.length || updates.length
                ? `Save ${pending.length + updates.length} ready questions to ${destination}`
                : "Save ready questions"}
            </button>
          )}
        </div>
      </div>
      ) : null}

      {confirmUpdate !== null && (
        <div className="confirmdialog" role="dialog" aria-modal="true" aria-labelledby="update-title">
          <div className="confirmcard">
            <h2 id="update-title">Update {confirmUpdate} existing questions?</h2>
            <p>This replaces the saved bank text for those questions. Other rows stay unchanged.</p>
            <div className="successactions">
              <button className="btn ghost" type="button" onClick={() => setConfirmUpdate(null)}>
                Cancel
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => {
                  const ids = new Set(scoped.filter((row) => row.bucket === "already_in_bank").map((row) => row.localId));
                  setRows((prev) => prev.map((row) => (ids.has(row.localId) ? { ...row, duplicateAction: "update" } : row)));
                  setConfirmUpdate(null);
                }}
              >
                Update {confirmUpdate} existing questions
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmUndo && (
        <div className="confirmdialog" role="dialog" aria-modal="true" aria-labelledby="undo-title">
          <div className="confirmcard">
            <h2 id="undo-title">Remove this import?</h2>
            <p>
              This removes the questions inserted from {confirmUndo.label}. Updated questions stay in the bank.
            </p>
            {undoError ? <p className="error">{undoError}</p> : null}
            <div className="successactions">
              <button className="btn ghost" type="button" disabled={undoBusy} onClick={() => setConfirmUndo(null)}>
                Cancel
              </button>
              <button className="btn primary" type="button" disabled={undoBusy} onClick={() => void undoBatches(confirmUndo.batchIds)}>
                {undoBusy ? "Removing…" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {current && (
        <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && setOpenId(null)}>
          <div className="drawer" role="dialog" aria-modal="true" aria-label={`Review question ${current.number}`}>
            <div className="drawerhead">
              <div>
                <h2>Question {current.number}</h2>
                <p className="sub">{files.find((file) => file.id === current.fileId)?.name}</p>
              </div>
              <button className="iconbtn" aria-label="Close question" type="button" onClick={() => setOpenId(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="drawerbody">
              <div className="croplabel">
                <strong>Original PDF</strong>
                <span>
                  Page {current.page} · Question {current.number}
                </span>
              </div>
              <div className="cropstage">
                {current.cropUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={current.cropUrl} alt={`Crop of question ${current.number}`} />
                ) : (
                  <p className="sub">Crop unavailable for this row.</p>
                )}
              </div>
              <div className="notice" style={current.bucket === "needs_fix" ? undefined : { color: "#455568" }}>
                <span>
                  {current.saveError ||
                    (current.bucket === "already_in_bank"
                      ? "This question is already in your bank."
                      : current.reasons[0] || (current.bucket === "ready" ? "Ready to save" : "This question still needs a fix."))}
                </span>
                {current.bucket === "already_in_bank" ? (
                  <button
                    className="btn small"
                    type="button"
                    onClick={() =>
                      setRows((prev) =>
                        prev.map((item) =>
                          item.localId === current.localId && item.fileId === current.fileId
                            ? { ...item, duplicateAction: item.duplicateAction === "update" ? "skip" : "update" }
                            : item,
                        ),
                      )
                    }
                  >
                    {current.duplicateAction === "update" ? "Keep existing" : "Update this question"}
                  </button>
                ) : null}
              </div>
              <div className="bilingual">
                <label className="field">
                  English question
                  <textarea className="control" rows={3} value={current.stemEn} onChange={(event) => void patchRow(current.localId, { stemEn: event.target.value })} />
                </label>
                <label className="field">
                  اردو سوال
                  <textarea className="control ur" lang="ur" dir="rtl" rows={3} value={current.stemUr} onChange={(event) => void patchRow(current.localId, { stemUr: event.target.value })} />
                </label>
              </div>
              {kind === "mcq" &&
                [0, 1, 2, 3].map((index) => {
                  const file = files.find((item) => item.id === current.fileId);
                  const englishPresent = Boolean(current.stemEn.trim() || current.optionsEn.some((option) => option.trim()));
                  const urduPresent = Boolean(current.stemUr.trim() || current.optionsUr.some((option) => option.trim()));
                  const urduOnly =
                    file?.profile === "chemistry-tech-urdu" ||
                    file?.profile === "urdu-only-rtl" ||
                    (urduPresent && !englishPresent);
                  const englishRequired = englishPresent || !urduOnly;
                  const urduRequired = urduPresent || urduOnly;
                  return (
                  <div className="optionrow" key={index}>
                    <label className="field">
                      <span className="optionlabel">
                        <span className="letter">{LETTERS[index]}</span> English option {LETTERS[index]}
                      </span>
                      <input
                        className={`control ${!englishRequired || current.optionsEn[index]?.trim() ? "" : "invalid"}`}
                        value={current.optionsEn[index]}
                        onChange={(event) => {
                          const optionsEn = [...current.optionsEn] as ReviewRow["optionsEn"];
                          optionsEn[index] = event.target.value;
                          void patchRow(current.localId, { optionsEn });
                        }}
                      />
                    </label>
                    <label className="field">
                      <span className="optionlabel">
                        <span className="letter">{LETTERS[index]}</span> Urdu option {LETTERS[index]}
                      </span>
                      <input
                        className={`control ur ${!urduRequired || current.optionsUr[index]?.trim() ? "" : "invalid"}`}
                        dir="rtl"
                        lang="ur"
                        value={current.optionsUr[index]}
                        onChange={(event) => {
                          const optionsUr = [...current.optionsUr] as ReviewRow["optionsUr"];
                          optionsUr[index] = event.target.value;
                          void patchRow(current.localId, { optionsUr });
                        }}
                      />
                    </label>
                  </div>
                  );
                })}
              <div className="editmeta">
                {kind === "mcq" && (
                  <div className="field">
                    <span>Correct answer</span>
                    <div className="answers">
                      {LETTERS.map((letter, index) => (
                        <button
                          key={letter}
                          className="anschoice"
                          aria-pressed={current.correctOptionIndex === index}
                          type="button"
                          onClick={() => void patchRow(current.localId, { correctOptionIndex: index, answer: letter })}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label className="field">
                  Difficulty
                  <select value={current.difficulty} onChange={(event) => void patchRow(current.localId, { difficulty: event.target.value as ReviewRow["difficulty"] })}>
                    <option value="easy">easy</option>
                    <option value="medium">medium</option>
                    <option value="hard">hard</option>
                  </select>
                </label>
                <label className="field">
                  Marks
                  <input className="control" type="number" min={1} value={current.marks} onChange={(event) => void patchRow(current.localId, { marks: Number(event.target.value) || 1 })} />
                </label>
              </div>
              {message ? <p className="error">{message}</p> : null}
            </div>
            <div className="drawerfoot">
              <div className="keys">
                <kbd>J</kbd>
                <kbd>K</kbd> navigate <kbd>1</kbd>–<kbd>4</kbd> answer <kbd>Enter</kbd> ready
              </div>
              <div>
                {readyBlock ? <p className="error">{readyBlock}</p> : null}
                <button className="btn primary" type="button" onClick={() => markReady(current.localId)}>
                  <Check size={16} /> {current.bucket === "ready" ? "Keep ready" : "Mark ready"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
