"use client";

import { FormEvent, useEffect, useState } from "react";
import { BidiMath } from "@/components/BidiMath";
import { GlassCard3D } from "@/components/GlassCard3D";
import { ClassShelf } from "@/components/coverage/ClassShelf";
import { ReportQuestionButton } from "@/components/reports/ReportQuestion";
import { englishCopy } from "@/lib/english-copy";
import { isolateMathForRtl, stripBidiMarks } from "@/lib/rtl-text";
import type { CatalogCurriculum, QuestionDTO } from "@/lib/types";

export default function QuestionsPage() {
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [questions, setQuestions] = useState<QuestionDTO[]>([]);
  const [region, setRegion] = useState("");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [type, setType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [search, setSearch] = useState("");
  const [stemEn, setStemEn] = useState("Solve $x^2 + 2xy + y^2 = 0$.");
  const [stemUr, setStemUr] = useState("$x^2 + 2xy + y^2 = 0$ حل کریں۔");
  const [stemAr, setStemAr] = useState("حل $x^2 + 2xy + y^2 = 0$.");
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [total, setTotal] = useState(0);
  const [role, setRole] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const pageSize = 200;

  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => setCatalog(d.catalog ?? []));
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => setRole(d.user?.role ?? null));
  }, []);

  function questionParams(offset: number) {
    const qs = new URLSearchParams();
    if (region) qs.set("region", region);
    if (curriculumId) qs.set("curriculumId", curriculumId);
    if (subjectId) qs.set("subjectId", subjectId);
    if (chapterId) qs.set("chapterId", chapterId);
    if (type) qs.set("type", type);
    if (difficulty) qs.set("difficulty", difficulty);
    if (search) qs.set("search", search);
    qs.set("limit", String(pageSize));
    qs.set("offset", String(offset));
    return qs;
  }

  async function load() {
    const res = await fetch(`/api/questions?${questionParams(0)}`);
    const data = await res.json();
    setQuestions(data.questions ?? []);
    setTotal(Number(data.total ?? data.questions?.length ?? 0));
    setLoaded(true);
  }

  async function loadMore() {
    setLoadingMore(true);
    const res = await fetch(`/api/questions?${questionParams(questions.length)}`);
    const data = await res.json();
    const next = (data.questions ?? []) as QuestionDTO[];
    setQuestions((prev) => {
      const seen = new Set(prev.map((q) => q.id));
      return [...prev, ...next.filter((q) => !seen.has(q.id))];
    });
    setTotal(Number(data.total ?? total));
    setLoadingMore(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, curriculumId, subjectId, chapterId, type, difficulty]);

  const curricula = catalog.filter((c) => !region || c.region === region);
  const curriculum = catalog.find((c) => c.id === curriculumId);
  const grades = curriculum?.grades ?? [];
  const subjects = (gradeId ? grades.filter((g) => g.id === gradeId) : grades).flatMap((g) =>
    g.subjects.map((subject) => ({ ...subject, gradeName: g.nameEn })),
  );
  const chapters = subjects.find((s) => s.id === subjectId)?.chapters ?? [];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!chapterId) {
      setMessage("Select a chapter before adding a custom question.");
      return;
    }
    const res = await fetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chapterId,
        stemEn,
        stemUr,
        stemAr,
        questionType: "short",
        difficulty: "medium",
        marks: 2,
        answerKeyEn: "$(x+y)^2 = 0$",
      }),
    });
    const data = await res.json();
    setMessage(res.ok ? "Custom question saved." : data.error);
    if (res.ok) load();
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Question bank</p>
          <span className="th-aqua-pill px-2.5 py-0.5 text-xs">Smart Syllabus 2027</span>
          <span className="th-pop-pill px-2.5 py-0.5 text-xs">Custom items</span>
        </div>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Search, filter, and add items</h1>
      </div>
      <ClassShelf
        role={role}
        selectedId={gradeId}
        onSelect={(item) => {
          setCurriculumId(item.curriculumId);
          setGradeId(item.id);
          setSubjectId("");
          setChapterId("");
        }}
      />
      <div className="glass-panel grid gap-3 p-3 md:grid-cols-3 xl:grid-cols-6">
        <select className="rounded-xl px-3 py-2" value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">All regions</option>
          <option value="PK">Pakistan</option>
          <option value="GCC">GCC</option>
        </select>
        <select
          className="rounded-xl px-3 py-2"
          value={curriculumId}
          onChange={(e) => {
            setCurriculumId(e.target.value);
            setGradeId("");
            setSubjectId("");
            setChapterId("");
          }}
        >
          <option value="">Curriculum</option>
          {curricula.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameEn}
            </option>
          ))}
        </select>
        <select
          className="rounded-xl px-3 py-2"
          value={gradeId}
          onChange={(e) => {
            setGradeId(e.target.value);
            setSubjectId("");
            setChapterId("");
          }}
        >
          <option value="">Class</option>
          {grades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nameEn}
            </option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">Subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {gradeId ? s.nameEn : `${s.gradeName} · ${s.nameEn}`}
            </option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
          <option value="">Chapter</option>
          {chapters.map((ch) => (
            <option key={ch.id} value={ch.id}>
              {ch.nameEn}
            </option>
          ))}
        </select>
        <select className="rounded-xl px-3 py-2" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Type</option>
          <option value="mcq">MCQ</option>
          <option value="short">Short</option>
          <option value="long">Long</option>
        </select>
        <select className="rounded-xl px-3 py-2" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
          <option value="">Difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>
      </div>
      <div className="flex gap-2">
        <input
          className="glass-input flex-1 rounded-xl px-3 py-2"
          placeholder="Search stems"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" onClick={load} className="btn-ghost px-4 py-2 text-sm">
          Search
        </button>
      </div>

      <form onSubmit={onSubmit} className="glass-panel grid gap-4 p-4 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="font-semibold">Add custom question</h2>
          <textarea className="w-full rounded-xl p-2 text-sm" rows={2} value={stemEn} onChange={(e) => setStemEn(e.target.value)} />
          <textarea
            className="font-urdu w-full rounded-xl p-2 text-right text-sm"
            dir="rtl"
            rows={2}
            value={isolateMathForRtl(stemUr)}
            onChange={(e) => setStemUr(stripBidiMarks(e.target.value))}
          />
          <textarea
            className="font-arabic w-full rounded-xl p-2 text-right text-sm"
            dir="rtl"
            rows={2}
            value={isolateMathForRtl(stemAr)}
            onChange={(e) => setStemAr(stripBidiMarks(e.target.value))}
          />
          <button className="btn-primary px-4 py-2 text-sm">Save custom question</button>
          {message ? <p className="text-sm text-[var(--th-accent-2)]">{message}</p> : null}
        </div>
        <div className="rounded-xl border border-[var(--th-border)] bg-[var(--th-surface)] p-3 text-[var(--th-text)]">
          <p className="mb-2 text-xs font-semibold uppercase text-[var(--th-text-2)]">Live KaTeX preview</p>
          <p className="mb-2">
            <BidiMath text={stemEn} />
          </p>
          <p className="font-urdu mb-2" dir="rtl">
            <BidiMath text={stemUr} dir="rtl" />
          </p>
          <p className="font-arabic" dir="rtl">
            <BidiMath text={stemAr} dir="rtl" />
          </p>
        </div>
      </form>

      <div className="space-y-3">
        {questions.map((q) => (
          <GlassCard3D key={q.id} className="p-4" tilt={false}>
            <p className="text-xs text-[var(--th-text-2)]">
              {q.curriculumName} · {q.subjectName} · {q.chapterName} · {q.questionType} · {q.difficulty}
              {q.smartSyllabus2027 ? ` · Smart Syllabus 2027 · ${q.smartSyllabusStatus ?? "included"}` : ""}
            </p>
            {englishCopy(q.stemEn, q.stemUr) ? (
              <p className="mt-1">
                <BidiMath text={englishCopy(q.stemEn, q.stemUr)} />
              </p>
            ) : null}
            {q.stemUr ? (
              <p className="font-urdu mt-1 text-right text-[var(--th-text)]" dir="rtl">
                <BidiMath text={q.stemUr} dir="rtl" />
              </p>
            ) : null}
            {q.stemAr ? (
              <p className="font-arabic mt-1 text-right text-[var(--th-text)]" dir="rtl">
                <BidiMath text={q.stemAr} dir="rtl" />
              </p>
            ) : null}
            <div className="mt-3">
              <ReportQuestionButton
                questionId={q.id}
                stem={q.stemEn}
                meta={[q.subjectName, q.chapterName].filter(Boolean).join(" · ")}
                sourceScreen="bank"
              />
            </div>
          </GlassCard3D>
        ))}
        {loaded && questions.length === 0 ? (
          <p className="text-sm text-[var(--th-text-2)]">No questions match your current filters.</p>
        ) : null}
        {loaded && questions.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-[var(--th-text-2)]">
              Showing {questions.length.toLocaleString()} of {total.toLocaleString()} questions
            </p>
            {questions.length < total ? (
              <button type="button" className="btn-ghost px-4 py-2 text-sm" disabled={loadingMore} onClick={loadMore}>
                {loadingMore ? "Loading…" : "Load more"}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
