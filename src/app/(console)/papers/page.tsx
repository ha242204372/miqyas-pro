"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import type { PaperDTO } from "@/lib/types";

type SavedPaper = PaperDTO & { mockExamId?: string | null };

export default function PapersPage() {
  const [papers, setPapers] = useState<SavedPaper[]>([]);
  const [search, setSearch] = useState("");
  const [region, setRegion] = useState("");
  const [medium, setMedium] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/papers");
    const data = await res.json();
    setPapers(data.papers ?? []);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return papers.filter((p) => {
      if (search && !p.title.toLowerCase().includes(search.toLowerCase())) return false;
      if (region && p.region !== region) return false;
      if (medium && p.medium !== medium) return false;
      return true;
    });
  }, [papers, search, region, medium]);

  async function duplicate(id: string) {
    await fetch(`/api/papers/${id}/duplicate`, { method: "POST" });
    await load();
  }
  async function remove(id: string) {
    if (!confirm("Delete this paper?")) return;
    await fetch(`/api/papers/${id}`, { method: "DELETE" });
    await load();
  }
  async function publish(id: string) {
    const res = await fetch(`/api/papers/${id}/publish-mock`, { method: "POST" });
    const data = await res.json();
    setMessage(res.ok ? `Published mock ${data.mockExam.accessCode}` : data.error);
    if (res.ok) await load();
  }

  async function download(path: string, fallback: string, pending: string) {
    setMessage(pending);
    const res = await fetch(path);
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Download failed"));
      return;
    }
    await downloadResponseFile(res, fallback);
    setMessage("Download ready.");
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Library</p>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">Print ready</span>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Saved drafts</span>
        </div>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Saved papers</h1>
      </div>
      <div className="glass-panel grid gap-3 p-3 md:grid-cols-3">
        <input
          className="rounded-xl px-3 py-2"
          placeholder="Search title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="rounded-xl px-3 py-2" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">All regions</option>
          <option value="PK">Pakistan</option>
          <option value="GCC">GCC</option>
        </select>
        <select className="rounded-xl px-3 py-2" value={medium} onChange={(e) => setMedium(e.target.value)}>
          <option value="">All media</option>
          <option value="en">English</option>
          <option value="ur">Urdu</option>
          <option value="ar">Arabic</option>
          <option value="dual_en_ur">Dual EN+UR</option>
          <option value="dual_en_ar">Dual EN+AR</option>
        </select>
      </div>
      {message ? <p className="text-sm text-[var(--th-accent-2)]">{message}</p> : null}
      <div className="grid gap-4">
        {filtered.map((p) => {
          const origin = typeof window !== "undefined" ? window.location.origin : "";
          const paperUrl = `${origin}/papers/${p.id}/print`;
          const mockUrl = p.mockExamId ? `${origin}/mock/${p.mockExamId}` : null;
          return (
            <GlassCard3D key={p.id} className="p-4" tilt={false}>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="font-semibold text-[var(--th-text)]">{p.title}</h2>
                  <p className="text-sm text-[var(--th-text-2)]">
                    {p.curriculumName} · {p.subjectName} · {p.medium} · {p.totalMarks} marks
                  </p>
                  <span className={`mt-2 px-2.5 py-0.5 text-xs ${p.status === "published" ? "th-aqua-pill" : "th-pop-pill"}`}>{p.status}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <Link href={`/builder?paperId=${p.id}`} className="btn-ghost px-3 py-1.5">
                    Open
                  </Link>
                  <button type="button" onClick={() => duplicate(p.id)} className="btn-ghost px-3 py-1.5">
                    Duplicate
                  </button>
                  <button
                    type="button"
                    className="btn-primary px-3 py-1.5"
                    onClick={() => download(`/api/papers/${p.id}/export/pdf?mode=paper&set=A&omr=${p.showOmrSheet ? "1" : "0"}`, `${p.title}.pdf`, "Preparing paper PDF…")}
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    className="btn-ghost px-3 py-1.5"
                    onClick={() => download(`/api/papers/${p.id}/export/docx?mode=paper&set=A&medium=${p.medium}`, `${p.title}.docx`, "Preparing editable Word…")}
                  >
                    Editable Word (.docx)
                  </button>
                  <button
                    type="button"
                    className="btn-emerald px-3 py-1.5"
                    onClick={() => download(`/api/papers/${p.id}/export/bundle?omr=${p.showOmrSheet ? "1" : "0"}`, `${p.title}-bundle.zip`, "Preparing Sets A–D bundle…")}
                  >
                    Download Full Bundle (Sets A–D + Keys + OMR)
                  </button>
                  <a href={`/papers/${p.id}/print`} target="_blank" className="btn-ghost px-3 py-1.5">
                    Print
                  </a>
                  <WhatsAppShareButton
                    share={{
                      title: p.title,
                      classLabel: p.headerJson?.classLabel,
                      subject: p.subjectName,
                      marks: p.totalMarks,
                      url: paperUrl,
                      mockUrl,
                    }}
                  />
                  <button type="button" onClick={() => publish(p.id)} className="btn-emerald px-3 py-1.5">
                    Publish mock
                  </button>
                  <button type="button" onClick={() => remove(p.id)} className="btn-ghost px-3 py-1.5 text-[var(--th-danger)]">
                    Delete
                  </button>
                </div>
              </div>
            </GlassCard3D>
          );
        })}
        {!filtered.length ? <p className="text-sm text-[var(--th-text-2)]">No papers match these filters.</p> : null}
      </div>
    </div>
  );
}
