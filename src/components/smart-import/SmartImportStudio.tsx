"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from "react";
import { CommandCentreChrome } from "@/components/command/CommandCentreChrome";
import { lockPageScroll } from "@/lib/scroll-lock";
import { rejectedFilesNotice } from "@/lib/smart-import/ui-copy";
import type { CatalogCurriculum } from "@/lib/types";
import "@/app/command-centre.css";
import "./smart-import.css";

type Fmt = "pdf" | "scan" | "photo" | "docx" | "xlsx" | "csv" | "bad";
type Bucket = "ready" | "needs_fix" | "already_in_bank";
type Filter = Bucket | "all";
type View = "upload" | "history";
type Phase = "empty" | "reading" | "scanned" | "error" | "check" | "partial" | "already" | "success";

type DraftSource = {
  format?: Fmt;
  page?: number;
  paragraph?: number;
  heading?: string;
  sheet?: string;
  row?: number;
  cells?: string[];
  snippet?: string;
  pageText?: string;
  bbox?: [number, number, number, number] | null;
  pageWidth?: number | null;
  pageHeight?: number | null;
};

type Draft = {
  id: string;
  fileId: string | null;
  questionNumber: number | null;
  stemEn: string;
  optionsEn: string[];
  correctOptionIndex: number | null;
  bucket: string;
  confidence: number;
  reasons: string[];
  duplicateQuestionId: string | null;
  duplicateAction: string;
  chapterId: string | null;
  source: DraftSource;
  reviewStatus: string;
  rejectReason: string | null;
};

type JobFile = {
  id: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
  status: string;
  error: string | null;
  extractedText: string | null;
  sheetJson: { name: string; headers: string[]; rows: string[][] } | null;
  pageCount: number;
};

type JobPage = {
  id: string;
  fileId: string;
  pageNumber: number;
  status: string;
  pageText: string | null;
  error: string | null;
  imageStorageKey: string | null;
  pageWidth: number | null;
  pageHeight: number | null;
};

type HistoryBatch = {
  id: string;
  fileName: string;
  format: string;
  subject: string;
  inserted: number;
  updated: number;
  who: string;
  when: string;
  status: "saved" | "removed" | "blocked";
  reason: string | null;
};

const LETTERS = ["A", "B", "C", "D"];
const ACCEPT = ".pdf,.docx,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.webp";
const FMT_LABEL: Record<Fmt, string> = { pdf: "PDF", scan: "Scanned PDF", photo: "Photo", docx: "Word", xlsx: "Excel", csv: "CSV", bad: "File" };

function formatOf(fileName: string, mimeType = ""): Fmt {
  const name = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (name.endsWith(".docx") || mime.includes("word")) return "docx";
  if (name.endsWith(".csv") || mime.includes("csv")) return "csv";
  if (name.endsWith(".xlsx") || name.endsWith(".xls") || mime.includes("sheet") || mime.includes("excel")) return "xlsx";
  if (/\.(png|jpe?g|webp)$/.test(name) || mime.startsWith("image/")) return "photo";
  if (name.includes("scan") && (name.endsWith(".pdf") || mime.includes("pdf"))) return "scan";
  if (name.endsWith(".pdf") || mime.includes("pdf")) return "pdf";
  return "bad";
}

function sizeLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function bucketOf(draft: Draft): Bucket {
  if (draft.bucket === "already_in_bank" || draft.duplicateQuestionId) return "already_in_bank";
  if (draft.reviewStatus === "approved" || draft.bucket === "ready") return "ready";
  return "needs_fix";
}

function reasonOf(draft: Draft) {
    if (draft.rejectReason || draft.reasons[0]) return draft.rejectReason || draft.reasons[0] || "";
    if (!draft.stemEn.trim()) return "Question text is missing";
    if (draft.optionsEn.some((option) => !option.trim())) return "An option is empty";
    if (draft.correctOptionIndex === null || draft.correctOptionIndex < 0) return "Answer key missing";
    return "";
}

function StudioInner({ instituteName, userName, role }: { instituteName: string; userName: string; role: string }) {
  const params = useSearchParams();
  const fileRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const [view, setView] = useState<View>(params.get("tab") === "history" ? "history" : "upload");
  const [phase, setPhase] = useState<Phase>("empty");
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [academyClasses, setAcademyClasses] = useState<{ id: string; gradeId: string; label: string; archivedAt: string | null }[]>([]);
  const [classGradeId, setClassGradeId] = useState("");
  const [subjectId, setSubjectId] = useState(params.get("subject") ?? params.get("subjectId") ?? "");
  const [chapterId, setChapterId] = useState(params.get("chapter") ?? params.get("chapterId") ?? "");
  const [queued, setQueued] = useState<File[]>([]);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [drag, setDrag] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [files, setFiles] = useState<JobFile[]>([]);
  const [pages, setPages] = useState<JobPage[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [filter, setFilter] = useState<Filter>("needs_fix");
  const [sel, setSel] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [history, setHistory] = useState<HistoryBatch[]>([]);
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savedInfo, setSavedInfo] = useState({ inserted: 0, updated: 0, attention: 0, batchId: null as string | null });

  const subjects = useMemo(
    () =>
      catalog.flatMap((curriculum) =>
        curriculum.grades
          .filter((grade) => !classGradeId || grade.id === classGradeId)
          .flatMap((grade) => grade.subjects.map((subject) => ({ ...subject, grade: grade.nameEn, gradeId: grade.id, curriculum: curriculum.nameEn }))),
      ),
    [catalog, classGradeId],
  );
  const subject = subjects.find((item) => item.id === subjectId) ?? subjects[0];
  const chapters = useMemo(() => subject?.chapters ?? [], [subject]);
  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0];
  const destLabel = subject && chapter ? `${subject.curriculum} · ${subject.grade} · ${subject.nameEn} · ${chapter.nameEn}` : "Choose a subject and chapter";

  const loadHistory = useCallback(async () => {
    const res = await fetch("/api/smart-import/history", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "History could not be loaded.");
    setHistory(data.batches ?? []);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/catalog").then((res) => res.json()),
      fetch("/api/classes").then((res) => (res.ok ? res.json() : { classes: [] })),
      loadHistory(),
    ])
      .then(([catalogJson, classJson]) => {
        setCatalog(catalogJson.catalog ?? []);
        setAcademyClasses((classJson.classes ?? []).filter((item: { archivedAt: string | null }) => !item.archivedAt));
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [loadHistory]);

  useEffect(() => {
    if (!subjectId && subjects[0]) setSubjectId(subjects[0].id);
  }, [subjectId, subjects]);

  useEffect(() => {
    if (subject && !chapters.some((item) => item.id === chapterId) && chapters[0]) setChapterId(chapters[0].id);
  }, [chapterId, chapters, subject]);

  const poll = useCallback(async (id: string) => {
    const res = await fetch(`/api/smart-import/jobs/${id}`, { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "The import job could not be loaded.");
    setFiles(data.files ?? []);
    setPages(data.pages ?? []);
    const status = data.job?.status as string;
    if (status === "queued" || status === "running") {
      setPhase("reading");
      return false;
    }
    const draftRes = await fetch(`/api/smart-import/jobs/${id}/drafts`, { cache: "no-store" });
    const draftJson = await draftRes.json();
    if (!draftRes.ok) throw new Error(draftJson.error ?? "Drafts could not be loaded.");
    const nextDrafts = (draftJson.drafts ?? []) as Draft[];
    setDrafts(nextDrafts);
    const unreadable = (data.files ?? []).some((file: JobFile) => file.status === "no_text_layer");
    if (!nextDrafts.length && unreadable) {
      setPhase("scanned");
      return true;
    }
    if (!nextDrafts.length) {
      setPhase("error");
      setError(data.job?.error || "No questions were found in these files.");
      return true;
    }
    const firstFix = nextDrafts.find((draft) => bucketOf(draft) === "needs_fix");
    setFilter(firstFix ? "needs_fix" : "all");
    setSel(firstFix?.id ?? nextDrafts[0]?.id ?? null);
    setPhase("check");
    return true;
  }, []);

  useEffect(() => {
    if (!jobId || phase !== "reading") return;
    let stop = false;
    const tick = async () => {
      try {
        const done = await poll(jobId);
        if (!done && !stop) window.setTimeout(tick, 800);
      } catch (err) {
        if (!stop) {
          setError(err instanceof Error ? err.message : "The import could not be read.");
          setPhase("error");
        }
      }
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [jobId, phase, poll]);

  function addFiles(list: FileList | File[]) {
    const next: File[] = [];
    const bad: { name: string; reason: string }[] = [];
    for (const file of Array.from(list)) {
      const fmt = formatOf(file.name, file.type);
      const sheet = fmt === "xlsx" || fmt === "csv";
      if (fmt === "bad") bad.push({ name: file.name, reason: "Not supported. Use PDF, Word, Excel, CSV, JPG, PNG or WebP." });
      else if (file.size > (sheet ? 10 : 20) * 1024 * 1024) bad.push({ name: file.name, reason: `Bigger than ${sheet ? "10" : "20"} MB. Split the file or compress it.` });
      else next.push(file);
    }
    setRejected(bad);
    setQueued((current) => [...current, ...next].slice(0, 10));
    setPhase(bad.length ? "error" : "empty");
    setError("");
  }

  async function startRead() {
    if (!queued.length || !subjectId || !chapterId) {
      setError("Choose a subject and chapter, then add at least one file.");
      return;
    }
    setError("");
    setPhase("reading");
    const form = new FormData();
    form.set("subjectId", subjectId);
    form.set("chapterId", chapterId);
    for (const file of queued) form.append("files", file);
    const res = await fetch("/api/smart-import/jobs", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      setPhase("error");
      setError(data.error ?? "The files could not be uploaded.");
      return;
    }
    setJobId(data.job.id);
  }

  async function patchDraft(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/smart-import/drafts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "The question could not be updated.");
    setDrafts((list) => list.map((draft) => (draft.id === id ? { ...draft, ...data.draft } : draft)));
  }

  const counts = {
    ready: drafts.filter((draft) => bucketOf(draft) === "ready").length,
    needs_fix: drafts.filter((draft) => bucketOf(draft) === "needs_fix").length,
    already_in_bank: drafts.filter((draft) => bucketOf(draft) === "already_in_bank").length,
  };
  const updates = drafts.filter((draft) => bucketOf(draft) === "already_in_bank" && draft.duplicateAction === "update" && draft.reviewStatus === "approved").length;
  const shown = drafts.filter((draft) => filter === "all" || bucketOf(draft) === filter);
  const current = drafts.find((draft) => draft.id === sel) ?? null;
  const currentFile = files.find((file) => file.id === current?.fileId) ?? files[0];
  const currentFmt = currentFile ? formatOf(currentFile.fileName, currentFile.mimeType) : "pdf";
  const saveCount = counts.ready + updates;
  const urduBlocked = drafts.some((draft) => (draft.rejectReason ?? "").includes("English MCQs only"));
  const step = phase === "check" ? 2 : phase === "partial" || phase === "already" || phase === "success" ? 3 : 1;

  async function markReady(id: string) {
    const draft = drafts.find((item) => item.id === id);
    if (!draft || bucketOf(draft) === "already_in_bank") return;
    if (!draft.stemEn.trim() || draft.optionsEn.some((option) => !option.trim()) || draft.correctOptionIndex === null || draft.correctOptionIndex < 0) return;
    await patchDraft(id, { reviewStatus: "approved", bucket: "ready" });
  }

  async function bulkApprove() {
    if (!jobId) return;
    const ids = drafts.filter((draft) => bucketOf(draft) === "ready").map((draft) => draft.id);
    if (!ids.length) return;
    const res = await fetch(`/api/smart-import/jobs/${jobId}/drafts/bulk`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ draftIds: ids, reviewStatus: "approved" }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Ready questions could not be approved.");
    setDrafts((list) => list.map((draft) => (ids.includes(draft.id) ? { ...draft, reviewStatus: "approved", bucket: "ready" } : draft)));
  }

  async function doSave() {
    if (!jobId) return;
    try {
      await bulkApprove();
      const updateIds = drafts.filter((draft) => bucketOf(draft) === "already_in_bank" && draft.duplicateAction === "update").map((draft) => draft.id);
      if (updateIds.length) {
        await fetch(`/api/smart-import/jobs/${jobId}/drafts/bulk`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ draftIds: updateIds, reviewStatus: "approved" }),
        });
      }
      const res = await fetch(`/api/smart-import/jobs/${jobId}/save`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Save failed.");
      setSavedInfo({ inserted: data.inserted ?? 0, updated: data.updated ?? 0, attention: counts.needs_fix, batchId: data.batchId ?? null });
      await loadHistory();
      if ((data.inserted ?? 0) + (data.updated ?? 0) === 0) setPhase("already");
      else setPhase(counts.needs_fix > 0 ? "partial" : "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    }
  }

  async function undoBatch(id: string) {
    const res = await fetch(`/api/smart-import/history/${id}/undo`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) {
      setHistory((rows) => rows.map((row) => (row.id === id ? { ...row, status: "blocked", reason: data.error ?? "This batch can't be removed." } : row)));
      setConfirmUndo(null);
      return;
    }
    setConfirmUndo(null);
    await loadHistory();
  }

  function move(dir: number) {
    if (!current) return;
    const index = shown.findIndex((draft) => draft.id === current.id);
    const next = shown[index + dir];
    if (next) {
      setSel(next.id);
      setModal(false);
    }
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (phase !== "check" || view !== "upload" || !current || modal) return;
    const target = event.target as HTMLElement;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
    if (["1", "2", "3", "4"].includes(event.key)) {
      event.preventDefault();
      void patchDraft(current.id, { correctOptionIndex: Number(event.key) - 1 });
    }
    if (event.key === "Enter") {
      event.preventDefault();
      void markReady(current.id);
    }
    if (event.key === "j" || event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    }
    if (event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    }
    if (event.key === "Escape") setSel(null);
  }

  useEffect(() => {
    if (!modal) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const root = modalRef.current;
    const items = () => [...(root?.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])") ?? [])];
    items()[0]?.focus();
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setModal(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = items();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    const unlock = lockPageScroll({
      documentElement: document.documentElement,
      body: document.body,
      innerWidth: window.innerWidth,
      direction: getComputedStyle(document.documentElement).direction,
    });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
      lastFocus.current?.focus();
    };
  }, [modal]);

  const unreadableFiles = files.filter((file) => file.status === "no_text_layer");
  const scanPages = pages.filter((page) => unreadableFiles.some((file) => file.id === page.fileId) || files.some((file) => file.id === page.fileId && formatOf(file.fileName, file.mimeType) !== "docx"));

  return (
    <CommandCentreChrome role={role} userName={userName} current="/import">
      <main className="main si" onKeyDown={onKey}>
        <div className="wrap">
          <div className="panel">
            <div className="head">
              <div>
                <h1>Import questions</h1>
                <p>Bring your papers into your academy&apos;s private bank. You check everything before it saves.</p>
              </div>
              <div className="tabs" role="tablist" aria-label="Import sections">
                <button role="tab" aria-selected={view === "upload"} onClick={() => setView("upload")}>Upload</button>
                <button role="tab" aria-selected={view === "history"} onClick={() => setView("history")}>History<span className="tcount">{history.length}</span></button>
              </div>
            </div>

            {loading ? <p className="sub" style={{ marginTop: 20 }}>Loading import…</p> : null}
            {error && phase !== "check" ? <div className="notice warn" role="alert"><div><b>{error}</b></div></div> : null}

            {view === "history" ? (
              <>
                <div className="hintro"><h2>Import history</h2><p className="sub">Each save is a batch. Undo takes back only the questions that batch inserted. Saves that changed nothing are not listed.</p></div>
                {history.length === 0 ? <div className="notice info"><div><b>No saved imports yet</b><p>Approve questions and save them to see a batch here.</p></div></div> : (
                  <div className="surface">
                    <table className="ht">
                      <thead><tr><th>File</th><th>Format</th><th>Subject · Chapter</th><th>Inserted</th><th>Updated</th><th>Who</th><th>When</th><th>Status</th><th></th></tr></thead>
                      <tbody>
                        {history.map((batch) => (
                          <tr key={batch.id}>
                            <td><b>{batch.fileName}</b></td>
                            <td><span className="fchip">{batch.format}</span></td>
                            <td>{batch.subject}</td>
                            <td>{batch.inserted}</td>
                            <td>{batch.updated > 0 ? `Updated ${batch.updated}` : "—"}</td>
                            <td>{batch.who}</td>
                            <td>{new Date(batch.when).toLocaleString()}</td>
                            <td><span className={`st ${batch.status}`}>{batch.status === "saved" ? "Saved" : batch.status === "removed" ? "Removed" : "Blocked"}</span>{batch.reason ? <div className="why">{batch.reason}</div> : null}</td>
                            <td>
                              {batch.status === "saved" && batch.inserted > 0 ? <button className="btn small" onClick={() => setConfirmUndo(batch.id)}>Undo</button> : null}
                              {batch.status === "blocked" ? <button className="btn small" disabled>Undo</button> : null}
                              {confirmUndo === batch.id ? <div className="confirm">Undo this save? {batch.inserted} question{batch.inserted === 1 ? "" : "s"} will be removed.<button className="btn small danger" onClick={() => void undoBatch(batch.id)}>Undo</button><button className="btn small" onClick={() => setConfirmUndo(null)}>Cancel</button></div> : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="hcards">
                      {history.map((batch) => (
                        <div className="hcard" key={batch.id}>
                          <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}><b>{batch.fileName}</b><span className="fchip">{batch.format}</span></div>
                          <dl>
                            <dt>Subject · Chapter</dt><dd>{batch.subject}</dd>
                            <dt>Inserted</dt><dd>{batch.inserted}</dd>
                            <dt>Updated</dt><dd>{batch.updated > 0 ? `Updated ${batch.updated}` : "—"}</dd>
                            <dt>Who</dt><dd>{batch.who}</dd>
                            <dt>When</dt><dd>{new Date(batch.when).toLocaleString()}</dd>
                            <dt>Status</dt><dd><span className={`st ${batch.status}`}>{batch.status}</span>{batch.reason ? <div className="why">{batch.reason}</div> : null}</dd>
                          </dl>
                          {batch.status === "saved" && batch.inserted > 0 ? <button className="btn small" onClick={() => setConfirmUndo(batch.id)}>Undo</button> : null}
                          {confirmUndo === batch.id ? <div className="confirm">Undo this save? {batch.inserted} will be removed.<button className="btn small danger" onClick={() => void undoBatch(batch.id)}>Undo</button><button className="btn small" onClick={() => setConfirmUndo(null)}>Cancel</button></div> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <ol className="stepper" aria-label="Import steps">
                  <li className="track" aria-hidden="true"><div className="fill" style={{ width: step === 1 ? "0%" : step === 2 ? "50%" : "100%" }} /></li>
                  {["Upload", "Check", "Save"].map((label, index) => {
                    const n = index + 1;
                    return <li key={label} className={n < step ? "done" : n === step ? "on" : ""} aria-current={n === step ? "step" : undefined}><span className="snum">{n < step ? "✓" : n}</span><span>{label}</span></li>;
                  })}
                </ol>

                {(phase === "empty" || phase === "reading" || phase === "scanned" || phase === "error") && (
                  <>
                    <div className="secrow" style={{ marginBottom: 0 }}>
                      <div><h2>Upload your files</h2><p className="sub">Choose the subject and chapter, then drop files. You check everything before it saves.</p></div>
                      <span className="dest">Saving to {instituteName} private bank</span>
                    </div>
                    <div className="destpick">
                      <label className="fld">Class
                        <select
                          value={classGradeId}
                          onChange={(event) => {
                            setClassGradeId(event.target.value);
                            setSubjectId("");
                            setChapterId("");
                          }}
                        >
                          <option value="">Shared PTB classes</option>
                          {academyClasses.map((item) => (
                            <option key={item.id} value={item.gradeId}>{item.label} · Your academy</option>
                          ))}
                        </select>
                      </label>
                      <label className="fld">Subject
                        <select value={subject?.id ?? ""} onChange={(event) => { setSubjectId(event.target.value); setChapterId(""); }}>
                          {subjects.map((item) => <option key={item.id} value={item.id}>{item.nameEn} · {item.grade}</option>)}
                        </select>
                      </label>
                      <label className="fld">Chapter
                        <select value={chapter?.id ?? ""} onChange={(event) => setChapterId(event.target.value)}>
                          {chapters.map((item) => <option key={item.id} value={item.id}>{item.nameEn}</option>)}
                        </select>
                      </label>
                    </div>
                    <div
                      className={"drop" + (drag ? " drag" : "")}
                      onDragOver={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDrag(true); }}
                      onDragLeave={() => setDrag(false)}
                      onDrop={(event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDrag(false); addFiles(event.dataTransfer.files); }}
                    >
                      <div>
                        <div className="dropicon" aria-hidden="true">↑</div>
                        <h3>Drop files here or browse</h3>
                        <p>Digital PDF, Word, Excel/CSV · English MCQs · up to 20 MB each (Excel/CSV 10 MB) · up to 10 files at once</p>
                        <p className="expnote"><span className="fchip f-exp">Experimental</span> Most text may need fixing. Check every question and option against the original.</p>
                        <div className="fmts">{(["pdf", "scan", "docx", "xlsx", "csv", "photo"] as Fmt[]).map((fmt) => <span key={fmt} className={`fchip f-${fmt}`}>{FMT_LABEL[fmt]}{(fmt === "scan" || fmt === "photo") ? " · Experimental" : ""}</span>)}</div>
                        <div className="dropacts">
                          <button className="btn primary" type="button" onClick={() => fileRef.current?.click()}>Browse files</button>
                          <a className="btn" href="/api/smart-import/template">Download Excel template</a>
                        </div>
                        <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(event: ChangeEvent<HTMLInputElement>) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
                        <div className="own"><span>Upload only material your academy owns or is licensed to use. Approved questions are saved privately to your academy&apos;s bank.</span></div>
                      </div>
                      <div className="stack" aria-hidden="true">
                        <div className="fmtcard"><span className="fchip">PDF</span><div><b>Digital PDF</b><small>Text is read directly · crop of each question</small></div></div>
                        <div className="fmtcard"><span className="fchip f-docx">Word</span><div><b>Word document</b><small>Source snippet of each question</small></div></div>
                        <div className="fmtcard"><span className="fchip f-scan">Scanned PDF</span><div><b>Scanned PDF or photo</b><small>Experimental · Most text may need fixing. Check every question and option against the original.</small></div></div>
                        <div className="fmtcard"><span className="fchip f-xlsx">Excel</span><div><b>Excel or CSV</b><small>Source row with mapped columns</small></div></div>
                      </div>
                    </div>

                    {phase === "scanned" || unreadableFiles.length ? (
                      <div className="notice warn" role="status">
                        <div>
                          <b>We couldn&apos;t read this scan clearly. Try a sharper photo, or add the questions by hand.</b>
                          <p>{unreadableFiles.map((file) => file.fileName).join(", ") || "This scan"} · Nothing from this file was imported. Experimental · Most text may need fixing. Check every question and option against the original.</p>
                          <div className="racts" style={{ justifyContent: "flex-start", marginTop: 10 }}>
                            <button className="btn small" type="button" onClick={() => fileRef.current?.click()}>Upload a sharper photo</button>
                            <Link className="btn small" href="/bank">Add questions by hand</Link>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {rejected.length ? (
                      <div className="notice warn" role="alert">
                        <div><b>{rejectedFilesNotice(rejected.length)}</b><p>{rejected.map((file) => `${file.name}: ${file.reason}`).join(" ")}</p></div>
                      </div>
                    ) : null}

                    {(queued.length > 0 || files.length > 0) && (
                      <div className="filesec">
                        <div className="secrow"><h2>{(files.length || queued.length) === 1 ? "1 file added" : `${files.length || queued.length} files added`}</h2>{phase === "reading" ? <span className="meta">Reading… you can keep this page open.</span> : null}</div>
                        <div className="surface">
                          {(files.length ? files : queued.map((file, index) => ({ id: String(index), fileName: file.name, mimeType: file.type, byteSize: file.size, status: "queued", error: null, extractedText: null, sheetJson: null, pageCount: 0 }))).map((file) => {
                            const fmt = formatOf(file.fileName, file.mimeType);
                            const filePages = pages.filter((page) => page.fileId === file.id);
                            const donePages = filePages.filter((page) => page.status !== "queued" && page.status !== "reading").length;
                            const progress = file.status === "ready" || file.status === "no_text_layer" ? 100 : file.status === "reading" ? Math.max(15, Math.round((donePages / Math.max(file.pageCount || filePages.length || 1, 1)) * 100)) : 0;
                            return (
                              <div className="filerow" key={file.id}>
                                <div className="fname"><span className={`fchip f-${fmt}`}>{FMT_LABEL[fmt]}{(fmt === "scan" || fmt === "photo") ? " · Experimental" : ""}</span><div><b>{file.fileName}</b><div className="meta">{sizeLabel(file.byteSize)}</div></div></div>
                                <div><span className="dest">{destLabel}</span></div>
                                <div className={`fstat ${file.status}`}>
                                  <b>{file.status === "reading" ? "Reading" : file.status === "queued" ? (phase === "reading" ? "Queued" : "Ready to read") : file.status === "no_text_layer" ? "Unreadable scan" : file.status === "ready" ? "Done" : file.status === "failed" ? "Failed" : file.status}</b>
                                  <span className="meta">{file.error || (file.status === "reading" ? `Reading · ${donePages} of ${file.pageCount || filePages.length || 1} pages` : file.status === "ready" ? "Ready to check" : "")}</span>
                                  {file.status === "reading" ? <div className="bar" role="progressbar" aria-label={`Reading ${file.fileName}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }} /></div> : null}
                                </div>
                                <span />
                              </div>
                            );
                          })}
                        </div>
                        {phase === "reading" && scanPages.length > 0 ? (
                          <div className="scanpages" aria-label="Progress per page" aria-live="polite">
                            <h3>{files[0]?.fileName} · {scanPages.filter((page) => page.status !== "queued").length} of {scanPages.length} pages read</h3>
                            {scanPages.map((page) => <div key={page.id} className={`scanpage ${page.status}`}><b>Page {page.pageNumber}</b>{page.status === "ready" ? "Done" : page.status === "no_text_layer" ? "No text layer" : page.status}</div>)}
                          </div>
                        ) : null}
                        <div className="secrow" style={{ marginTop: 16, justifyContent: "flex-end" }}>
                          {phase !== "reading" && phase !== "scanned" && !files.length ? <button className="btn primary" type="button" onClick={() => void startRead()} disabled={!queued.length}>Read {queued.length} file{queued.length === 1 ? "" : "s"}</button> : null}
                          {phase === "scanned" ? <button className="btn" type="button" onClick={() => { setPhase("empty"); setQueued([]); setFiles([]); setPages([]); setJobId(null); }}>Import more questions</button> : null}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {phase === "check" && (
                  <>
                    <div className="secrow">
                      <div><h2>Check your questions</h2><p className="sub">{drafts.length} questions from {files.map((file) => file.fileName).join(", ")}. Start with the ones that need a fix.</p></div>
                      <span className="dest">Destination: {instituteName} private bank</span>
                    </div>
                    {files.some((file) => formatOf(file.fileName, file.mimeType) === "scan" || formatOf(file.fileName, file.mimeType) === "photo") ? <div className="notice" style={{ marginTop: 0, marginBottom: 16 }}><span className="fchip f-exp">Experimental</span><div><b>Scanned PDF and photo import is Experimental</b><p>Most text may need fixing. Check every question and option against the original.</p></div></div> : null}
                    {urduBlocked ? <div className="notice info" style={{ marginTop: 0, marginBottom: 16 }}><div><b>v1.5 preview · Urdu right-to-left</b><p>v1 imports English MCQs only. Urdu rows stay rejected and cannot be saved in v1.</p></div></div> : null}
                    {drafts.length === 0 ? <div className="notice info"><div><b>No questions to check</b><p>This job produced 0 rows. Upload a digital PDF, Word, or Excel file.</p></div></div> : null}
                    <div className="buckets" role="group" aria-label="Question buckets">
                      <button className="bucket ready" aria-pressed={filter === "ready"} onClick={() => setFilter("ready")}><span>Ready</span><strong>{counts.ready}</strong><small>Will be added to your private bank</small></button>
                      <button className="bucket fix" aria-pressed={filter === "needs_fix"} onClick={() => setFilter("needs_fix")}><span>Needs fix</span><strong>{counts.needs_fix}</strong><small>Only these need your attention</small></button>
                      <button className="bucket dup" aria-pressed={filter === "already_in_bank"} onClick={() => setFilter("already_in_bank")}><span>Already in bank</span><strong>{counts.already_in_bank}</strong><small>Skipped unless you choose Update</small></button>
                    </div>
                    <div className="toolbar">
                      <div className="filters">
                        {(["needs_fix", "ready", "already_in_bank", "all"] as Filter[]).map((item) => <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item === "needs_fix" ? "Needs fix" : item === "ready" ? "Ready" : item === "already_in_bank" ? "Already in bank" : "All"} {item === "all" ? drafts.length : counts[item]}</button>)}
                      </div>
                      <button className="btn small" type="button" onClick={() => void bulkApprove()}>Approve ready rows</button>
                      <span className="keys"><kbd>1</kbd>–<kbd>4</kbd> set answer · <kbd>Enter</kbd> mark ready · <kbd>J</kbd>/<kbd>K</kbd> next/previous</span>
                    </div>
                    <div className={"checkgrid" + (current ? " open" : "")}>
                      <div className="surface">
                        <table className="qt">
                          <thead><tr><th>#</th><th>Format</th><th>Question</th><th>Answer</th><th>Confidence</th><th>Status</th><th>Reason</th></tr></thead>
                          <tbody>
                            {shown.length === 0 ? <tr><td colSpan={7} className="meta">No questions in this filter.</td></tr> : null}
                            {shown.map((draft) => {
                              const file = files.find((item) => item.id === draft.fileId);
                              const fmt = file ? formatOf(file.fileName, file.mimeType) : "pdf";
                              const bucket = bucketOf(draft);
                              return (
                                <tr key={draft.id} className={sel === draft.id ? "sel" : ""} onClick={() => setSel(draft.id)} tabIndex={0} onKeyDown={(event) => { if (event.key === " ") { event.preventDefault(); setSel(draft.id); } }}>
                                  <td>{draft.questionNumber ?? "—"}</td>
                                  <td><span className={`fchip f-${fmt}`}>{FMT_LABEL[fmt]}</span></td>
                                  <td className="stem">{draft.stemEn}</td>
                                  <td><span className={"ans" + (draft.correctOptionIndex === null || draft.correctOptionIndex < 0 ? " miss" : "")}>{draft.correctOptionIndex === null || draft.correctOptionIndex < 0 ? "?" : LETTERS[draft.correctOptionIndex]}</span></td>
                                  <td><span className={"conf " + (draft.confidence >= 90 ? "hi" : "lo")}>{draft.confidence}</span></td>
                                  <td><span className={`bk ${bucket}`}>{bucket === "ready" ? "Ready" : bucket === "needs_fix" ? "Needs fix" : draft.duplicateAction === "update" ? "Update" : "Already in bank"}</span></td>
                                  <td className="reason">{reasonOf(draft) || "—"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                        <div className="cards">
                          {shown.map((draft) => {
                            const file = files.find((item) => item.id === draft.fileId);
                            const fmt = file ? formatOf(file.fileName, file.mimeType) : "pdf";
                            const bucket = bucketOf(draft);
                            return (
                              <button key={draft.id} className={"qcard" + (sel === draft.id ? " sel" : "")} onClick={() => setSel(draft.id)}>
                                <span className="qtop"><span>#{draft.questionNumber ?? "—"}</span><span className={`fchip f-${fmt}`}>{FMT_LABEL[fmt]}</span><span className={`bk ${bucket}`}>{bucket === "ready" ? "Ready" : bucket === "needs_fix" ? "Needs fix" : "Already in bank"}</span></span>
                                <span className="qstem" style={{ display: "block" }}>{draft.stemEn}</span>
                                {reasonOf(draft) ? <span className="reason" style={{ display: "block" }}>{reasonOf(draft)}</span> : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {current ? (
                        <aside className="drawer" aria-label={`Question ${current.questionNumber ?? ""}`}>
                          <div className="dhead">
                            <div>
                              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><b>Question {current.questionNumber ?? ""}</b><span className={`fchip f-${currentFmt}`}>{FMT_LABEL[currentFmt]}</span><span className={`bk ${bucketOf(current)}`}>{bucketOf(current) === "ready" ? "Ready" : bucketOf(current) === "needs_fix" ? "Needs fix" : "Already in bank"}</span></div>
                              <div className="meta">{currentFile?.fileName} · confidence {current.confidence}{current.correctOptionIndex === null ? " · answer missing" : ""}</div>
                            </div>
                            <button className="iconbtn" onClick={() => setSel(null)} aria-label="Close question">✕</button>
                          </div>
                          <div className="dbody">
                            {reasonOf(current) && bucketOf(current) !== "ready" ? <div className="notice warn" style={{ marginTop: 0, padding: "8px 12px" }}><div><b>{reasonOf(current)}</b></div></div> : null}
                            <Evidence draft={current} file={currentFile} pages={pages} jobId={jobId} onOpen={() => setModal(true)} />
                            <div className="fields">
                              <label className="fld">Question<textarea rows={2} value={current.stemEn} onChange={(event) => void patchDraft(current.id, { stemEn: event.target.value, reviewStatus: "pending", bucket: "needs_fix", reasons: event.target.value.trim() ? current.reasons : ["Question text is missing"] })} /></label>
                              {current.optionsEn.map((option, index) => (
                                <div className={"optrow" + (current.correctOptionIndex === index ? " correct" : "")} key={index}>
                                  <span className="ol">{LETTERS[index]}</span>
                                  <input aria-label={`Option ${LETTERS[index]}`} value={option} onChange={(event) => {
                                    const options = [...current.optionsEn];
                                    options[index] = event.target.value;
                                    void patchDraft(current.id, { optionsEn: options, reviewStatus: "pending", bucket: "needs_fix" });
                                  }} />
                                </div>
                              ))}
                              <div className="fld">Correct answer
                                <div className="anspick">{LETTERS.map((letter, index) => <button key={letter} aria-pressed={current.correctOptionIndex === index} onClick={() => void patchDraft(current.id, { correctOptionIndex: index })}>{letter}</button>)}</div>
                              </div>
                              <label className="fld">Chapter
                                <select value={current.chapterId ?? chapterId} onChange={(event) => void patchDraft(current.id, { chapterId: event.target.value })}>
                                  {chapters.map((item) => <option key={item.id} value={item.id}>{item.nameEn}</option>)}
                                </select>
                              </label>
                              {bucketOf(current) === "already_in_bank" ? (
                                <div className="notice" style={{ marginTop: 0 }}>
                                  <div style={{ flex: 1 }}><b>{current.duplicateAction === "update" ? "This question will update the saved copy" : "Already in your private bank · skipped"}</b><p>Update applies to this question only.</p></div>
                                  <button className="btn small" onClick={() => void patchDraft(current.id, { duplicateAction: current.duplicateAction === "update" ? "skip" : "update", reviewStatus: current.duplicateAction === "update" ? "pending" : "approved" })}>{current.duplicateAction === "update" ? "Keep existing" : "Update this question"}</button>
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="dfoot">
                            <div className="nav2">
                              <button className="iconbtn" onClick={() => move(-1)} aria-label="Previous question">‹</button>
                              <button className="iconbtn" onClick={() => move(1)} aria-label="Next question">›</button>
                            </div>
                            {bucketOf(current) !== "already_in_bank" ? <button className="btn primary" disabled={bucketOf(current) === "ready"} onClick={() => void markReady(current.id)}>{bucketOf(current) === "ready" ? "Ready" : "Mark ready"}</button> : null}
                          </div>
                        </aside>
                      ) : null}
                    </div>
                  </>
                )}

                {(phase === "partial" || phase === "success" || phase === "already") && (
                  <div className={"result" + (phase === "success" ? " success-in" : "")}>
                    <div className="rhero">
                      <div className={"tick" + (phase === "already" ? " neutral" : phase === "partial" ? " part" : "")}>✓</div>
                      <h2>{phase === "already" ? "Nothing new to save" : phase === "partial" ? `Saved ${savedInfo.inserted} · ${savedInfo.attention} need attention` : `${savedInfo.inserted} question${savedInfo.inserted === 1 ? "" : "s"} saved to ${instituteName} private bank`}</h2>
                      <p>{phase === "already" ? "Every question in this file is already in your private bank. No batch was added to History." : "Only the questions you approved were written."}</p>
                      <div className="racts">
                        {phase !== "already" ? <Link className="btn primary" href="/bank">View in private bank</Link> : null}
                        {phase === "partial" ? <button className="btn" onClick={() => { setPhase("check"); setFilter("needs_fix"); }}>Continue fixing</button> : null}
                        {phase !== "already" ? <button className="btn danger" onClick={() => setView("history")}>Undo this save</button> : null}
                        <button className="btn" onClick={() => { setPhase("empty"); setQueued([]); setFiles([]); setDrafts([]); setJobId(null); setView("upload"); }}>Import more questions</button>
                      </div>
                    </div>
                  </div>
                )}

                {view === "upload" && (phase === "empty" || phase === "reading" || phase === "scanned" || phase === "error" || phase === "check") ? (
                  <div className="savebar">
                    <span className="lock">{phase === "check" ? `${counts.needs_fix} need fix · ${counts.already_in_bank - updates} skipped${updates ? ` · ${updates} to update` : ""}` : "Read your files to review questions before saving."}</span>
                    <button className="btn primary" disabled={phase !== "check" || saveCount === 0 || urduBlocked} onClick={() => void doSave()}>
                      {urduBlocked && phase === "check" ? "v1.5 preview · Urdu saving is not available in v1" : `Save ${saveCount} ready question${saveCount === 1 ? "" : "s"} to ${instituteName} private bank`}
                    </button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
        {modal && current ? (
          <div className="overlay" onClick={() => setModal(false)} role="dialog" aria-modal="true" aria-label="Source">
            <div className="modal" onClick={(event) => event.stopPropagation()} ref={modalRef}>
              <div className="mhead">
                <b>{currentFmt === "docx" ? `Full document · ${currentFile?.fileName}` : currentFmt === "xlsx" || currentFmt === "csv" ? `Full sheet · ${current.source.sheet ?? currentFile?.fileName}` : currentFmt === "photo" ? "Full photo" : `Full page · page ${current.source.page ?? 1}`}</b>
                <button className="iconbtn" onClick={() => setModal(false)} aria-label="Close">✕</button>
              </div>
              <div className="mbody">
                <SourceModalBody draft={current} file={currentFile} pages={pages} jobId={jobId} />
              </div>
            </div>
          </div>
        ) : null}
      </main>
    </CommandCentreChrome>
  );
}

function pageImageUrl(jobId: string | null, page?: JobPage) {
  if (!jobId || !page?.imageStorageKey) return "";
  return `/api/smart-import/jobs/${jobId}/pages/${page.id}/image`;
}

function PdfCrop({ draft, page, jobId }: { draft: Draft; page?: JobPage; jobId: string | null }) {
  const src = pageImageUrl(jobId, page);
  const bbox = draft.source.bbox;
  const width = draft.source.pageWidth ?? page?.pageWidth ?? 0;
  const height = draft.source.pageHeight ?? page?.pageHeight ?? 0;
  if (!src) return <div className="paper">The page image is not available for this question.</div>;
  if (!bbox || !width || !height) {
    return (
      <div className="cropmiss">
        <img className="photo" alt={`Page ${draft.source.page ?? 1}`} src={src} />
        <p className="meta">Could not locate this question on the page</p>
      </div>
    );
  }
  const boxW = Math.max(1, bbox[2] - bbox[0]);
  const boxH = Math.max(1, bbox[3] - bbox[1]);
  return (
    <div className="cropbox" style={{ aspectRatio: `${boxW} / ${boxH}` }}>
      <img
        alt={`Question crop from page ${draft.source.page ?? 1}`}
        src={src}
        style={{
          width: `${(width / boxW) * 100}%`,
          insetInlineStart: `${(-bbox[0] / boxW) * 100}%`,
          top: `${(-bbox[1] / boxH) * 100}%`,
        }}
      />
    </div>
  );
}

function FullPageImage({ page, jobId, fileName }: { page?: JobPage; jobId: string | null; fileName: string }) {
  const [zoom, setZoom] = useState(1);
  const src = pageImageUrl(jobId, page);
  if (!src) return <div className="fullpage">The page image is not available.</div>;
  return (
    <div className="fullpageimg">
      <div className="zoombar">
        <button className="btn small" type="button" onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.25).toFixed(2))))}>Zoom out</button>
        <span className="meta">{Math.round(zoom * 100)}%</span>
        <button className="btn small" type="button" onClick={() => setZoom((value) => Math.min(3, Number((value + 0.25).toFixed(2))))}>Zoom in</button>
      </div>
      <img alt={`Full page from ${fileName}`} src={src} style={{ width: `${zoom * 100}%` }} />
    </div>
  );
}

function Evidence({ draft, file, pages, jobId, onOpen }: { draft: Draft; file?: JobFile; pages: JobPage[]; jobId: string | null; onOpen: () => void }) {
  const fmt = file ? formatOf(file.fileName, file.mimeType) : (draft.source.format ?? "pdf");
  const image = fmt === "pdf" || fmt === "scan" || fmt === "photo";
  const page = pages.find((item) => item.fileId === file?.id && item.pageNumber === (draft.source.page ?? 1));
  return (
    <div className="evi">
      <div className="evihead">
        <span>{image ? (fmt === "photo" ? "Question crop · photo" : `Question crop · page ${draft.source.page ?? 1}`) : fmt === "docx" ? "Source Snippet Card" : "Source Row Card"}</span>
        <button className="btn small" type="button" onClick={onOpen}>{image ? (fmt === "photo" ? "Open full photo" : "Open full page") : fmt === "docx" ? "Open full document" : "Open full sheet"}</button>
      </div>
      {image && fmt === "photo" && jobId && file ? <img className="photo" alt="" src={`/api/smart-import/jobs/${jobId}/files/${file.id}`} /> : null}
      {image && fmt !== "photo" ? <PdfCrop draft={draft} page={page} jobId={jobId} /> : null}
      {image && (page?.pageText || draft.source.pageText) ? <pre className="ocrtext" aria-label="OCR text">{page?.pageText || draft.source.pageText}</pre> : null}
      {fmt === "docx" ? <div className="snip"><div className="pn">Paragraph {draft.source.paragraph ?? 1}{draft.source.heading ? ` · ${draft.source.heading}` : ""}</div><div><b>{draft.questionNumber}.</b> <mark>{draft.stemEn}</mark></div>{draft.optionsEn.map((option, index) => <div key={index}>({LETTERS[index]?.toLowerCase()}) <mark>{option || "—"}</mark></div>)}</div> : null}
      {(fmt === "xlsx" || fmt === "csv") ? (
        <>
          <div className="snip" style={{ paddingBottom: 6 }}><div className="pn">Sheet <b>{draft.source.sheet ?? file?.sheetJson?.name}</b> · Row <b>{draft.source.row ?? "—"}</b> · raw cells as uploaded</div></div>
          <div className="rowcard"><table className="raw"><thead><tr>{(file?.sheetJson?.headers ?? draft.source.cells ?? []).map((header, index) => <th key={index}>{header || `Col ${index + 1}`}</th>)}</tr></thead><tbody><tr className="hl">{(draft.source.cells ?? []).map((cell, index) => <td key={index}>{cell || "(empty)"}</td>)}</tr></tbody></table></div>
        </>
      ) : null}
    </div>
  );
}

function SourceModalBody({ draft, file, pages, jobId }: { draft: Draft; file?: JobFile; pages: JobPage[]; jobId: string | null }) {
  const fmt = file ? formatOf(file.fileName, file.mimeType) : (draft.source.format ?? "pdf");
  if (fmt === "photo" && jobId && file) return <img className="photo" alt={file.fileName} src={`/api/smart-import/jobs/${jobId}/files/${file.id}`} />;
  if (fmt === "pdf" || fmt === "scan") {
    const page = pages.find((item) => item.fileId === file?.id && item.pageNumber === (draft.source.page ?? 1));
    return <FullPageImage page={page} jobId={jobId} fileName={file?.fileName ?? "page"} />;
  }
  if (fmt === "docx") return <div className="doc">{file?.extractedText || draft.source.snippet || draft.stemEn}</div>;
  const sheet = file?.sheetJson;
  return (
    <div className="sheetwrap">
      <table className="raw">
        <thead><tr>{(sheet?.headers ?? []).map((header, index) => <th key={index}>{header}</th>)}</tr></thead>
        <tbody>{(sheet?.rows ?? []).map((row, index) => <tr key={index} className={draft.source.row === index + 2 ? "hl" : ""}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell || "(empty)"}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function SmartImportStudio(props: { instituteName: string; userName: string; role: string }) {
  return (
    <Suspense fallback={<p className="mq" style={{ padding: 24 }}>Loading import…</p>}>
      <StudioInner {...props} />
    </Suspense>
  );
}
