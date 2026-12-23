"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PaperDTO } from "@/lib/types";

export default function PapersPage() {
  const [papers, setPapers] = useState<PaperDTO[]>([]);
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
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">Library</p>
        <h1 className="text-2xl font-bold">Saved papers</h1>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <input
          className="rounded-xl border px-3 py-2"
          placeholder="Search title"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="rounded-xl border px-3 py-2" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">All regions</option>
          <option value="PK">Pakistan</option>
          <option value="GCC">GCC</option>
        </select>
        <select className="rounded-xl border px-3 py-2" value={medium} onChange={(e) => setMedium(e.target.value)}>
          <option value="">All media</option>
          <option value="en">English</option>
          <option value="ur">Urdu</option>
          <option value="ar">Arabic</option>
          <option value="dual_en_ur">Dual EN+UR</option>
          <option value="dual_en_ar">Dual EN+AR</option>
        </select>
      </div>
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <div className="grid gap-4">
        {filtered.map((p) => (
          <article key={p.id} className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="font-semibold">{p.title}</h2>
                <p className="text-sm text-slate-500">
                  {p.curriculumName} · {p.subjectName} · {p.medium} · {p.totalMarks} marks · {p.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/builder?paperId=${p.id}`} className="rounded-lg border px-3 py-1.5">
                  Open
                </Link>
                <button type="button" onClick={() => duplicate(p.id)} className="rounded-lg border px-3 py-1.5">
                  Duplicate
                </button>
                <a href={`/api/papers/${p.id}/export/docx`} className="rounded-lg border px-3 py-1.5">
                  DOCX
                </a>
                <a href={`/papers/${p.id}/print`} target="_blank" className="rounded-lg border px-3 py-1.5">
                  Print
                </a>
                <button type="button" onClick={() => publish(p.id)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-white">
                  Publish mock
                </button>
                <button type="button" onClick={() => remove(p.id)} className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-700">
                  Delete
                </button>
              </div>
            </div>
          </article>
        ))}
        {!filtered.length ? <p className="text-sm text-slate-500">No papers match these filters.</p> : null}
      </div>
    </div>
  );
}
