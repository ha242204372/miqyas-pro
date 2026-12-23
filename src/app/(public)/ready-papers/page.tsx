"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";

type Ready = {
  id: string;
  slug: string;
  title: string;
  curriculumSlug: string;
  classLabel: string;
  subjectLabel: string;
  medium: string;
  paperId: string | null;
  descriptionEn: string | null;
};

export default function ReadyPapersPage() {
  const [papers, setPapers] = useState<Ready[]>([]);
  const [curriculum, setCurriculum] = useState("");
  const [klass, setKlass] = useState("");
  const [subject, setSubject] = useState("");
  const [medium, setMedium] = useState("");

  useEffect(() => {
    fetch("/api/public/ready-papers")
      .then((r) => r.json())
      .then((d) => setPapers(d.papers ?? []));
  }, []);

  const filtered = useMemo(
    () =>
      papers.filter((p) => {
        if (curriculum && p.curriculumSlug !== curriculum) return false;
        if (klass && p.classLabel !== klass) return false;
        if (subject && p.subjectLabel !== subject) return false;
        if (medium && p.medium !== medium) return false;
        return true;
      }),
    [papers, curriculum, klass, subject, medium],
  );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Free library</p>
        <h1 className="text-2xl font-bold text-white">Ready papers hub</h1>
      </div>
      <div className="glass-panel grid gap-3 p-3 md:grid-cols-4">
        <select className="rounded-xl px-3 py-2" value={curriculum} onChange={(e) => setCurriculum(e.target.value)}>
          <option value="">All curricula</option>
          {[...new Set(papers.map((p) => p.curriculumSlug))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={klass} onChange={(e) => setKlass(e.target.value)}>
          <option value="">All classes</option>
          {[...new Set(papers.map((p) => p.classLabel))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={subject} onChange={(e) => setSubject(e.target.value)}>
          <option value="">All subjects</option>
          {[...new Set(papers.map((p) => p.subjectLabel))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={medium} onChange={(e) => setMedium(e.target.value)}>
          <option value="">All media</option>
          <option value="en">English</option>
          <option value="ur">Urdu</option>
          <option value="ar">Arabic</option>
          <option value="dual_en_ur">Dual EN+UR</option>
        </select>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((p) => (
          <GlassCard3D key={p.id} className="p-5">
            <p className="text-xs uppercase text-emerald-200">
              {p.curriculumSlug} · {p.classLabel} · {p.medium}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">{p.title}</h2>
            <p className="text-sm text-slate-300">{p.descriptionEn}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              {p.paperId ? (
                <>
                  <a href={`/papers/${p.paperId}/print`} className="btn-ghost px-3 py-1.5">
                    Preview / Print
                  </a>
                  <a href={`/api/public/papers/${p.paperId}/docx`} className="btn-ghost px-3 py-1.5">
                    DOCX
                  </a>
                  <Link href={`/builder?paperId=${p.paperId}`} className="btn-primary px-3 py-1.5">
                    Open in Paper Studio
                  </Link>
                </>
              ) : (
                <Link href="/builder" className="btn-primary px-3 py-1.5">
                  Open in Paper Studio
                </Link>
              )}
            </div>
          </GlassCard3D>
        ))}
      </div>
    </div>
  );
}
