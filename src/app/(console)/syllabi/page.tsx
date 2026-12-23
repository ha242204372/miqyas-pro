"use client";

import { FormEvent, useEffect, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import type { CatalogCurriculum } from "@/lib/types";

type Profile = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  nameUr: string;
  academicYear: string;
  profileType: string;
  descriptionEn: string | null;
  curriculumName: string;
  rulesJson: {
    counts?: { mcq?: number; short?: number; long?: number };
    chapterWeightages?: Record<string, number>;
    includedSloCodes?: string[];
    excludedSloCodes?: string[];
  };
};

type Slo = {
  id: string;
  code: string;
  titleEn: string;
  isAlpIncluded: boolean;
};

export default function SyllabiPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [slos, setSlos] = useState<Slo[]>([]);
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [curriculumId, setCurriculumId] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/syllabi");
    const data = await res.json();
    setProfiles(data.profiles ?? []);
    setSlos(data.slos ?? []);
  }

  useEffect(() => {
    load();
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const items = (d.catalog ?? []) as CatalogCurriculum[];
        setCatalog(items);
        setCurriculumId(items.find((c) => c.slug === "ptb")?.id ?? items[0]?.id ?? "");
      });
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/syllabi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        curriculumId,
        slug: String(form.get("slug") || ""),
        nameEn: String(form.get("nameEn") || ""),
        profileType: String(form.get("profileType") || "alp"),
        academicYear: String(form.get("academicYear") || "2026"),
        rulesText: String(form.get("rulesText") || ""),
        batchTag: form.get("batchTag") === "on",
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Syllabus profile saved." : data.error);
    if (res.ok) load();
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Syllabus engine</p>
        <h1 className="text-2xl font-bold text-white">ALP, pairing schemes, and GCC blueprints</h1>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {profiles.map((profile) => (
          <GlassCard3D key={profile.id} className="p-5">
            <p className="text-xs font-semibold uppercase text-emerald-200">
              {profile.profileType.replace("_", " ")} · {profile.academicYear}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">{profile.nameEn}</h2>
            <p className="text-sm text-slate-300">{profile.curriculumName}</p>
            <p className="mt-2 text-sm text-slate-300">{profile.descriptionEn}</p>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-slate-400">MCQ</dt>
                <dd className="font-semibold text-white">{profile.rulesJson.counts?.mcq ?? 0}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Short</dt>
                <dd className="font-semibold text-white">{profile.rulesJson.counts?.short ?? 0}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Long</dt>
                <dd className="font-semibold text-white">{profile.rulesJson.counts?.long ?? 0}</dd>
              </div>
            </dl>
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase text-slate-400">Chapter weightage</p>
              <ul className="mt-1 space-y-1 text-sm text-slate-200">
                {Object.entries(profile.rulesJson.chapterWeightages ?? {}).map(([chapter, weight]) => (
                  <li key={chapter} className="flex justify-between">
                    <span>{chapter}</span>
                    <span>{weight}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-3 max-h-64 overflow-auto text-xs text-slate-200">
              {(profile.rulesJson.includedSloCodes ?? []).map((code) => {
                const slo = slos.find((s) => s.code === code);
                return (
                  <p key={code}>
                    ✓ {code} {slo ? `· ${slo.titleEn}` : ""}
                  </p>
                );
              })}
              {(profile.rulesJson.excludedSloCodes ?? []).map((code) => (
                <p key={code} className="text-rose-200">
                  ✕ {code}
                </p>
              ))}
            </div>
          </GlassCard3D>
        ))}
      </div>

      <GlassCard3D className="p-5" tilt={false}>
        <h2 className="mb-3 font-semibold text-white">Create / import syllabus profile</h2>
        <form onSubmit={onSubmit} className="grid gap-3 md:grid-cols-2">
          <select className="rounded-xl px-3 py-2" value={curriculumId} onChange={(e) => setCurriculumId(e.target.value)}>
            {catalog.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEn}
              </option>
            ))}
          </select>
          <input name="slug" required placeholder="slug e.g. ptb-alp-2027" className="rounded-xl px-3 py-2" />
          <input name="nameEn" required placeholder="Profile name" className="rounded-xl px-3 py-2" />
          <select name="profileType" className="rounded-xl px-3 py-2">
            <option value="alp">ALP</option>
            <option value="pairing_scheme">Pairing scheme</option>
            <option value="gcc_blueprint">GCC blueprint</option>
          </select>
          <input name="academicYear" defaultValue="2026" className="rounded-xl px-3 py-2" />
          <label className="flex items-center gap-2 text-sm text-slate-200">
            <input type="checkbox" name="batchTag" />
            Batch-tag matching curriculum questions
          </label>
          <textarea
            name="rulesText"
            rows={6}
            className="rounded-xl p-3 text-sm md:col-span-2"
            placeholder='Paste JSON rules or lines like "MCQ 8", "Short 4", "Long 2"'
          />
          <button className="btn-primary px-4 py-2 text-sm md:col-span-2">Save syllabus profile</button>
        </form>
        {message ? <p className="mt-2 text-sm text-emerald-200">{message}</p> : null}
      </GlassCard3D>
    </div>
  );
}
