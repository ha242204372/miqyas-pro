"use client";

import { useEffect, useMemo, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import { pairingTotals, parseNoticeText, type PairingRow, type SmartRow } from "@/lib/syllabus-parser";
import { OFFICIAL_PDF_LIBRARY } from "@/data/official-pk-schemes";
import { SYLLABUS_PRESETS } from "@/lib/syllabus-presets";
import type { CatalogCurriculum } from "@/lib/types";

type Profile = {
  id: string;
  slug: string;
  nameEn: string;
  academicYear: string;
  profileType: string;
  descriptionEn: string | null;
  curriculumName: string;
  rulesJson: {
    counts?: { mcq?: number; short?: number; long?: number };
    chapterWeightages?: Record<string, number>;
  };
};

type Scheme = {
  id: string;
  slug: string;
  nameEn: string;
  kind: string;
  academicYear: string;
  rowsJson: Record<string, unknown>[];
};

const SMART_CSV = `chapter_no,chapter_title,status,included_topics,excluded_topics
1,Kinematics,included,"1.1, 1.2","
2,Dynamics,partial,"2.1","2.4"
`;
const PAIRING_CSV = `chapter_no,chapter_title,mcq,short,long_slot,marks
1,Kinematics,4,3,Q5(a),18
2,Dynamics,4,3,Q5(b),18
`;

export default function SyllabiPage() {
  const [tab, setTab] = useState<"file" | "paste" | "presets" | "pdfs">("file");
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [schemes, setSchemes] = useState<Scheme[]>([]);
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [curriculumId, setCurriculumId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [nameEn, setNameEn] = useState("Imported Smart Syllabus 2027");
  const [paste, setPaste] = useState("Ch 1: 2 MCQ, 3 Short, Long Q5(a)\nCh 1 - Included: 1.1, 1.2 | Excluded: 1.3");
  const [smartRows, setSmartRows] = useState<SmartRow[]>([]);
  const [pairingRows, setPairingRows] = useState<PairingRow[]>([]);
  const [hint, setHint] = useState("");
  const [message, setMessage] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [presetGroup, setPresetGroup] = useState<"all" | "9th" | "10th" | "11th" | "12th" | "FBISE" | "GCC">("all");
  const [presetQuery, setPresetQuery] = useState("");

  const curriculum = catalog.find((c) => c.id === curriculumId);
  const subjects = curriculum?.grades.flatMap((g) => g.subjects.map((s) => ({ ...s, grade: g.nameEn }))) ?? [];
  const totals = useMemo(() => pairingTotals(pairingRows), [pairingRows]);

  async function load() {
    const [syllabi, imported] = await Promise.all([fetch("/api/syllabi"), fetch("/api/syllabi/import")]);
    const syllabiData = await syllabi.json();
    const importData = await imported.json();
    setProfiles(syllabiData.profiles ?? []);
    setSchemes(importData.schemes ?? []);
  }

  useEffect(() => {
    load();
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const items = (d.catalog ?? []) as CatalogCurriculum[];
        setCatalog(items);
        const ptb = items.find((c) => c.slug === "ptb") ?? items[0];
        setCurriculumId(ptb?.id ?? "");
        setSubjectId(ptb?.grades[0]?.subjects[0]?.id ?? "");
      });
  }, []);

  function applyParsed(parsed: { smartRows?: SmartRow[]; pairingRows?: PairingRow[] }, nextHint = "") {
    setSmartRows(parsed.smartRows ?? []);
    setPairingRows(parsed.pairingRows ?? []);
    setHint(nextHint);
  }

  async function onFile(file: File) {
    const form = new FormData();
    form.set("file", file);
    const res = await fetch("/api/syllabi/extract", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Unable to read file");
      return;
    }
    applyParsed(data.parsed ?? {}, data.hint ?? "");
    if (data.extractedText && !(data.parsed?.smartRows?.length || data.parsed?.pairingRows?.length)) {
      setPaste(data.extractedText);
    }
    setNameEn(file.name.replace(/\.[^.]+$/, ""));
  }

  function downloadCsv(kind: "smart" | "pairing") {
    const blob = new Blob([kind === "smart" ? SMART_CSV : PAIRING_CSV], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = kind === "smart" ? "smart-syllabus-sample.csv" : "pairing-scheme-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function saveScheme(source: string) {
    const res = await fetch("/api/syllabi/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId,
        subjectId,
        nameEn,
        academicYear: "2027",
        source,
        smartRows,
        pairingRows,
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? data.message : data.error);
    if (res.ok) load();
  }

  async function importPreset(id: string) {
    const preset = SYLLABUS_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    const cur = catalog.find((c) => c.slug === preset.curriculumSlug);
    const subject = cur?.grades.find((g) => g.slug === preset.gradeSlug)?.subjects.find((s) => s.slug === preset.subjectSlug);
    setCurriculumId(cur?.id ?? curriculumId);
    setSubjectId(subject?.id ?? subjectId);
    setNameEn(preset.name);
    setSmartRows(preset.smartRows);
    setPairingRows(preset.pairingRows);
    const res = await fetch("/api/syllabi/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId: cur?.id ?? curriculumId,
        subjectId: subject?.id,
        nameEn: preset.name,
        slug: preset.id,
        academicYear: preset.academicYear,
        source: "preset",
        sourceUrl: preset.sourceUrl,
        notification: preset.notification,
        notes: preset.notes,
        totalMarks: preset.totalMarks,
        smartRows: preset.smartRows,
        pairingRows: preset.pairingRows,
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? `${preset.name}: ${data.message}` : data.error);
    if (res.ok) load();
  }

  async function removeScheme(id: string) {
    await fetch(`/api/syllabi/import/${id}`, { method: "DELETE" });
    load();
  }

  async function editScheme(scheme: Scheme) {
    const smart = (scheme.rowsJson ?? []).filter((r) => "status" in r) as unknown as SmartRow[];
    const pairing = (scheme.rowsJson ?? []).filter((r) => "mcq" in r) as unknown as PairingRow[];
    setNameEn(scheme.nameEn);
    setSmartRows(smart);
    setPairingRows(pairing);
    setMessage(`Editing ${scheme.nameEn}. Update the preview table, then Save & Sync.`);
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Syllabus engine</p>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">ALP profiles</span>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Smart Syllabus 2027</span>
        </div>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Smart Syllabus 2027 and pairing scheme upload</h1>
        <p className="text-sm text-[var(--th-text-2)]">اسمارٹ نصاب اور پیئرنگ اسکیم — upload, paste, or import an official preset.</p>
      </div>

      <GlassCard3D className="p-5" tilt={false}>
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            ["file", "Upload File"],
            ["paste", "Quick Paste"],
            ["presets", "Official Presets"],
            ["pdfs", "Official PDF Library"],
          ].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setTab(id as typeof tab)} className={tab === id ? "btn-primary px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm"}>
              {label}
            </button>
          ))}
        </div>

        {tab !== "pdfs" ? (
        <div className="mb-4 grid gap-3 md:grid-cols-3">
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
                {s.grade} · {s.nameEn}
              </option>
            ))}
          </select>
          <input className="rounded-xl px-3 py-2" value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        ) : null}

        {tab === "file" ? (
          <div
            className={`rounded-2xl border border-dashed p-6 text-center ${dragOver ? "border-emerald-300 bg-[var(--th-surface-2)]" : "border-[var(--th-border)]"}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const file = e.dataTransfer.files[0];
              if (file) onFile(file);
            }}
          >
            <p className="text-[var(--th-text)]">Drag and drop PNG, JPG, WEBP, PDF, CSV or JSON</p>
            <input className="mt-3 w-full text-sm" type="file" accept=".png,.jpg,.jpeg,.webp,.pdf,.csv,.json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => downloadCsv("smart")}>
                Download Sample CSV · Smart Syllabus
              </button>
              <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => downloadCsv("pairing")}>
                Download Sample CSV · Pairing Scheme
              </button>
            </div>
          </div>
        ) : null}

        {tab === "paste" ? (
          <div className="space-y-3">
            <textarea className="w-full rounded-xl p-3 text-sm" rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} />
            <button
              type="button"
              className="btn-primary px-4 py-2 text-sm"
              onClick={() => {
                const parsed = parseNoticeText(paste);
                if (!parsed.smartRows.length && !parsed.pairingRows.length) {
                  applyParsed(parsed, "No chapters or topics could be parsed. Paste chapter or topic text, then try Auto-Parse again.");
                  return;
                }
                applyParsed(parsed);
              }}
            >
              Auto-Parse
            </button>
          </div>
        ) : null}

        {tab === "presets" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(["all", "9th", "10th", "11th", "12th", "FBISE", "GCC"] as const).map((group) => (
                <button key={group} type="button" onClick={() => setPresetGroup(group)} className={presetGroup === group ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"}>
                  {group === "all" ? "All" : group}
                </button>
              ))}
            </div>
            <input className="w-full rounded-xl px-3 py-2" placeholder="Search official presets" value={presetQuery} onChange={(e) => setPresetQuery(e.target.value)} />
            <button
              type="button"
              className="btn-emerald px-4 py-2 text-sm"
              onClick={async () => {
                const targets = SYLLABUS_PRESETS.filter((p) => p.group === "9th" || p.group === "10th" || p.group === "11th" || p.group === "12th");
                for (const preset of targets) await importPreset(preset.id);
                setMessage(`Imported ${targets.length} official Grades 9–12 schemes.`);
              }}
            >
              Import All Grades 9–12 Official Schemes
            </button>
            <div className="grid gap-2 md:grid-cols-2">
              {SYLLABUS_PRESETS.filter((preset) => (presetGroup === "all" || preset.group === presetGroup) && preset.name.toLowerCase().includes(presetQuery.toLowerCase())).map((preset) => (
                <button key={preset.id} type="button" className="preset-card text-sm" onClick={() => importPreset(preset.id)}>
                  <span className="block text-xs uppercase text-[var(--th-accent-2)]">{preset.group} · {preset.academicYear}</span>
                  {preset.name}
                  <span className="mt-1 block text-xs text-[var(--th-text-2)]">{preset.notification || preset.sourceUrl}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "pdfs" ? (
          <div className="space-y-3">
            <div>
              <h2 className="font-semibold text-[var(--th-text)]">Official PDF Library (Grades 9–12)</h2>
              <p className="text-sm text-[var(--th-text-2)]">PECTAA pairing schemes and Smart Syllabus / ALP PDFs hosted in Miqyas Pro.</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {OFFICIAL_PDF_LIBRARY.map((pdf) => (
                <div key={pdf.filename} className="rounded-2xl border border-[var(--th-border)] bg-[var(--th-surface)] p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-0.5 text-xs text-[var(--th-accent)]">Grade {pdf.grade}</span>
                    <span className="rounded-full bg-[var(--th-highlight-soft)] px-2 py-0.5 text-xs text-[var(--th-accent-2)]">{pdf.category}</span>
                  </div>
                  <p className="break-all text-sm font-medium text-[var(--th-text)]">{pdf.filename}</p>
                  <p className="mt-1 text-xs text-[var(--th-text-2)]">{pdf.pages} pages · {(pdf.sizeBytes / (1024 * 1024)).toFixed(2)} MB</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a className="btn-primary px-3 py-1.5 text-sm" href={pdf.href} target="_blank" rel="noreferrer">
                      View PDF
                    </a>
                    <a className="btn-ghost px-3 py-1.5 text-sm" href={pdf.href} download={pdf.filename}>
                      Download PDF
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {hint ? <p className="mt-3 text-sm text-[var(--th-warn)]">{hint}</p> : null}
      </GlassCard3D>

      {tab !== "pdfs" ? (
      <GlassCard3D className="overflow-x-auto p-5" tilt={false}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-[var(--th-text)]">Editable preview</h2>
          <span className="th-pop-pill px-2 py-0.5 text-xs">Smart Syllabus 2027</span>
        </div>
        <h3 className="mb-2 text-sm font-semibold text-[var(--th-text-2)]">Smart Syllabus rows</h3>
        <div className="mb-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-[var(--th-text-2)]">
              <th className="p-2">Chapter #</th>
              <th className="p-2">Chapter Title</th>
              <th className="p-2">Status</th>
              <th className="p-2">Included Topics</th>
              <th className="p-2">Excluded Topics</th>
            </tr>
          </thead>
          <tbody>
            {smartRows.map((row, i) => (
              <tr key={`s-${i}`}>
                <td className="p-1"><input className="w-16 rounded px-2 py-1" value={row.chapterNo} onChange={(e) => setSmartRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, chapterNo: Number(e.target.value) } : r)))} /></td>
                <td className="p-1"><input className="w-full rounded px-2 py-1" value={row.chapterTitle} onChange={(e) => setSmartRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, chapterTitle: e.target.value } : r)))} /></td>
                <td className="p-1">
                  <select className="rounded px-2 py-1" value={row.status} onChange={(e) => setSmartRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: e.target.value as SmartRow["status"] } : r)))}>
                    <option value="included">Included</option>
                    <option value="partial">Partial</option>
                    <option value="excluded">Excluded</option>
                  </select>
                </td>
                <td className="p-1"><input className="w-full rounded px-2 py-1" value={row.includedTopics} onChange={(e) => setSmartRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, includedTopics: e.target.value } : r)))} /></td>
                <td className="p-1"><input className="w-full rounded px-2 py-1" value={row.excludedTopics} onChange={(e) => setSmartRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, excludedTopics: e.target.value } : r)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <button type="button" className="btn-ghost mb-4 px-3 py-1 text-xs" onClick={() => setSmartRows((prev) => [...prev, { chapterNo: prev.length + 1, chapterTitle: "", status: "included", includedTopics: "", excludedTopics: "" }])}>
          Add smart syllabus row
        </button>

        <h3 className="mb-2 text-sm font-semibold text-[var(--th-text-2)]">Pairing Scheme rows</h3>
        <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="text-[var(--th-text-2)]">
              <th className="p-2">Chapter #</th>
              <th className="p-2">Title</th>
              <th className="p-2">MCQs</th>
              <th className="p-2">Short Qs</th>
              <th className="p-2">Long slot</th>
              <th className="p-2">Marks</th>
            </tr>
          </thead>
          <tbody>
            {pairingRows.map((row, i) => (
              <tr key={`p-${i}`}>
                <td className="p-1"><input className="w-16 rounded px-2 py-1" value={row.chapterNo} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, chapterNo: Number(e.target.value) } : r)))} /></td>
                <td className="p-1"><input className="w-full rounded px-2 py-1" value={row.chapterTitle} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, chapterTitle: e.target.value } : r)))} /></td>
                <td className="p-1"><input className="w-16 rounded px-2 py-1" value={row.mcq} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, mcq: Number(e.target.value) } : r)))} /></td>
                <td className="p-1"><input className="w-16 rounded px-2 py-1" value={row.short} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, short: Number(e.target.value) } : r)))} /></td>
                <td className="p-1"><input className="w-24 rounded px-2 py-1" value={row.longSlot} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, longSlot: e.target.value } : r)))} /></td>
                <td className="p-1"><input className="w-16 rounded px-2 py-1" value={row.marks} onChange={(e) => setPairingRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, marks: Number(e.target.value) } : r)))} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p className="mt-2 text-sm text-[var(--th-text-2)]">
          Live total: {totals.mcq} MCQ · {totals.short} Short · {totals.long} Long · {totals.marks} marks
        </p>
        <button type="button" className="btn-ghost mt-2 px-3 py-1 text-xs" onClick={() => setPairingRows((prev) => [...prev, { chapterNo: prev.length + 1, chapterTitle: "", mcq: 0, short: 0, longSlot: "", marks: 0 }])}>
          Add pairing row
        </button>
        <button type="button" className="btn-primary mt-4 px-4 py-2 text-sm" onClick={() => saveScheme(tab)}>
          Save & Sync to System
        </button>
        {message ? <p className="mt-2 text-sm text-[var(--th-accent-2)]">{message}</p> : null}
      </GlassCard3D>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-2">
        {schemes.map((scheme) => (
          <GlassCard3D key={scheme.id} className="p-5">
            <p className="text-xs uppercase text-[var(--th-accent-2)]">{scheme.kind} · {scheme.academicYear}</p>
            <h2 className="text-lg font-semibold text-[var(--th-text)]">{scheme.nameEn}</h2>
            <p className="text-sm text-[var(--th-text-2)]">{scheme.slug}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => editScheme(scheme)}>
                Edit
              </button>
              <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => removeScheme(scheme.id)}>
                Delete
              </button>
            </div>
          </GlassCard3D>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {profiles.filter((profile) => !schemes.some((scheme) => scheme.slug === profile.slug)).map((profile) => (
          <GlassCard3D key={profile.id} className="p-5">
            <p className="text-xs font-semibold uppercase text-[var(--th-accent-2)]">
              {profile.profileType.replace("_", " ")} · {profile.academicYear}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[var(--th-text)]">{profile.nameEn}</h2>
            <p className="text-sm text-[var(--th-text-2)]">{profile.curriculumName}</p>
            <p className="mt-2 text-sm text-[var(--th-text-2)]">{profile.descriptionEn}</p>
          </GlassCard3D>
        ))}
      </div>
    </div>
  );
}
