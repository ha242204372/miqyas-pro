"use client";

import { useEffect, useMemo, useState } from "react";
import { BidiMath } from "@/components/BidiMath";
import { GlassCard3D } from "@/components/GlassCard3D";
import { PdfMcqIngest } from "@/components/PdfMcqIngest";
import { draftIdentity } from "@/lib/draft-identity";
import type { CatalogCurriculum } from "@/lib/types";

type Draft = {
  id: string;
  sourceId: string;
  chapterId: string | null;
  questionType: "mcq" | "short" | "long";
  difficulty: string;
  marks: number;
  stemEn: string;
  stemUr: string | null;
  stemAr: string | null;
  optionsEn: string[] | null;
  latexValid: boolean;
  duplicateScore: number;
  syllabusTags: string[];
  status: string;
};

type Source = {
  id: string;
  title: string;
  extractedText: string | null;
  imageDataUrl: string | null;
};

const SAMPLE = String.raw`Q1. A car accelerates uniformly at $2\,\mathrm{m/s^2}$ from rest. Velocity after $5\,\mathrm{s}$ is:
A) $5\,\mathrm{m/s}$
B) $7\,\mathrm{m/s}$
C) $10\,\mathrm{m/s}$
D) $20\,\mathrm{m/s}$

Q2. Define uniform acceleration.

Long Question: Derive $S = v_i t + \frac{1}{2}at^2$ using a velocity-time graph.`;

export default function IngestPage() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [curriculumId, setCurriculumId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [syllabusTag, setSyllabusTag] = useState("ptb-alp-2026");
  const [text, setText] = useState(SAMPLE);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; type: string } | null>(null);
  const [badge, setBadge] = useState("Local question parser");
  const [sources, setSources] = useState<Source[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"ok" | "error">("ok");

  async function load() {
    const res = await fetch("/api/ingest");
    const data = await res.json();
    setBadge(data.badge ?? badge);
    setSources(data.sources ?? []);
    const pendingDrafts = (data.drafts ?? []).filter((d: Draft) => d.status === "pending_review");
    const unique = new Map<string, Draft>();
    for (const draft of pendingDrafts) {
      const key = draftIdentity(draft.stemEn);
      if (!unique.has(key)) unique.set(key, draft);
    }
    setDrafts([...unique.values()]);
  }

  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const items = (d.catalog ?? []) as CatalogCurriculum[];
        setCatalog(items);
        const ptb = items.find((c) => c.slug === "ptb");
        const physics = ptb?.grades[0]?.subjects.find((s) => s.slug === "physics");
        if (ptb && physics) {
          setCurriculumId(ptb.id);
          setSubjectId(physics.id);
          setChapterId(physics.chapters[0]?.id ?? "");
        }
      });
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const curriculum = catalog.find((c) => c.id === curriculumId);
  const subjects = curriculum?.grades.flatMap((g) => g.subjects) ?? [];
  const chapters = subjects.find((s) => s.id === subjectId)?.chapters ?? [];
  const pending = useMemo(() => drafts, [drafts]);

  function onFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      setPreview(String(reader.result));
      setFileMeta({ name: file.name, type: file.type });
    };
    reader.readAsDataURL(file);
  }

  async function extract() {
    if (!text.trim() && !preview) {
      setMessageTone("error");
      setMessage("Paste question text or upload an image before extracting.");
      return;
    }
    if (!curriculumId) {
      setMessageTone("error");
      setMessage("Choose a curriculum before extracting.");
      return;
    }
    const res = await fetch("/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fileMeta?.name || "Pasted exam text",
        curriculumId,
        subjectId,
        chapterId,
        syllabusTag,
        sourceType: preview ? "past_paper_image" : "raw_text",
        fileName: fileMeta?.name,
        mimeType: fileMeta?.type,
        imageDataUrl: preview,
        text,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setMessageTone(res.ok ? "ok" : "error");
    setMessage(data.note || (res.ok ? `Extracted ${data.drafts?.length ?? 0} drafts` : data.error || "Could not extract questions."));
    if (data.badge) setBadge(data.badge);
    await load();
  }

  async function approve(id: string) {
    const res = await fetch(`/api/ingest/drafts/${id}/approve`, { method: "POST" });
    const data = await res.json();
    setMessage(res.ok ? "Approved and published to the question bank." : data.error);
    await load();
  }

  async function reject(id: string) {
    await fetch(`/api/ingest/drafts/${id}/reject`, { method: "POST" });
    await load();
  }

  async function saveDraft(draft: Draft) {
    await fetch(`/api/ingest/drafts/${draft.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    await load();
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Knowledge ingest</p>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">Local parser</span>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Review queue</span>
        </div>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Book, image, and text to question bank</h1>
        <p className="mt-2 inline-flex rounded-full border border-[var(--th-border)] bg-[var(--th-surface-2)] px-3 py-1 text-xs text-[var(--th-accent-2)]">
          {badge}
        </p>
      </div>

      <PdfMcqIngest catalog={catalog} />

      <GlassCard3D className="p-4" tilt={false}>
        <div
          className="rounded-2xl border border-dashed border-[var(--th-border)] p-4"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) onFile(file);
          }}
        >
          <p className="text-sm text-[var(--th-text-2)]">Drop a PNG / JPG / WebP textbook or past-paper image, or paste text below.</p>
          <input
            className="mt-3 block w-full text-sm"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFile(file);
            }}
          />
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Source preview" className="mt-3 max-h-56 rounded-xl border border-[var(--th-border)]" />
          ) : null}
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <select className="rounded-xl px-3 py-2" value={curriculumId} onChange={(e) => setCurriculumId(e.target.value)}>
            {catalog.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
              </option>
            ))}
          </select>
          <select className="rounded-xl px-3 py-2" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameEn}
              </option>
            ))}
          </select>
          <select className="rounded-xl px-3 py-2" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
            {chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.nameEn}
              </option>
            ))}
          </select>
          <select className="rounded-xl px-3 py-2" value={syllabusTag} onChange={(e) => setSyllabusTag(e.target.value)}>
            <option value="ptb-alp-2026">ptb-alp-2026</option>
            <option value="ptb-pairing-2026">ptb-pairing-2026</option>
            <option value="qudurat-2026-blueprint">qudurat-2026-blueprint</option>
          </select>
        </div>
        <textarea
          className="mt-3 w-full rounded-xl p-3 text-sm"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="button" onClick={extract} className="btn-primary mt-3 px-4 py-2 text-sm">
          Extract questions
        </button>
        {message ? (
          <p className={`mt-2 text-sm ${messageTone === "error" ? "text-[var(--th-warn)]" : "text-[var(--th-accent-2)]"}`}>{message}</p>
        ) : null}
      </GlassCard3D>

      <div className="grid gap-4 xl:grid-cols-2">
        <GlassCard3D className="p-4" tilt={false}>
          <h2 className="mb-3 font-semibold text-[var(--th-text)]">Original source</h2>
          {sources[0]?.imageDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={sources[0].imageDataUrl} alt="Stored source" className="mb-3 max-h-64 rounded-xl" />
          ) : null}
          <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap text-sm text-[var(--th-text-2)]">
            {text || sources[0]?.extractedText}
          </pre>
        </GlassCard3D>
        <div className="space-y-3">
          <h2 className="font-semibold text-[var(--th-text)]">Review & approve queue</h2>
          {pending.map((draft) => (
            <GlassCard3D key={draft.id} className="p-4" tilt={false}>
              <div className="mb-2 flex flex-wrap gap-2 text-xs">
                <span className={`rounded-full px-2 py-1 ${draft.latexValid ? "bg-[var(--th-highlight-soft)] text-[var(--th-accent-2)]" : "bg-[#fff4e5] text-[var(--th-warn)]"}`}>
                  {draft.latexValid ? "LaTeX Valid" : "LaTeX Warning"}
                </span>
                <span className="th-pop-pill px-2 py-1 text-xs">
                  Duplicate {(draft.duplicateScore * 100).toFixed(0)}%
                </span>
                <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-1">{draft.questionType}</span>
              </div>
              <textarea
                className="w-full rounded-xl p-2 text-sm"
                rows={3}
                value={draft.stemEn}
                onChange={(e) =>
                  setDrafts((prev) => prev.map((d) => (d.id === draft.id ? { ...d, stemEn: e.target.value } : d)))
                }
              />
              <div className="mt-2 text-sm text-[var(--th-text)]">
                <BidiMath text={draft.stemEn} />
              </div>
              {draft.stemUr ? (
                <p className="font-urdu mt-2 text-[var(--th-text)]" dir="rtl">
                  <BidiMath text={draft.stemUr} dir="rtl" />
                </p>
              ) : null}
              {draft.stemAr ? (
                <p className="font-arabic mt-2 text-[var(--th-text)]" dir="rtl">
                  <BidiMath text={draft.stemAr} dir="rtl" />
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => saveDraft(draft)} className="btn-ghost px-3 py-1.5 text-sm">
                  Save edits
                </button>
                <button type="button" onClick={() => approve(draft.id)} className="btn-emerald px-3 py-1.5 text-sm">
                  Approve & publish
                </button>
                <button type="button" onClick={() => reject(draft.id)} className="btn-ghost px-3 py-1.5 text-sm">
                  Reject
                </button>
              </div>
            </GlassCard3D>
          ))}
          {!pending.length ? <p className="text-sm text-[var(--th-text-2)]">No pending drafts.</p> : null}
        </div>
      </div>
    </div>
  );
}
