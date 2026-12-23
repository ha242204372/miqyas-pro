"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PaperPreview } from "@/components/PaperPreview";
import { ScaledPreview } from "@/components/ScaledPreview";
import { BidiMath } from "@/components/BidiMath";
import type { CatalogCurriculum, Medium, QuestionDTO } from "@/lib/types";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";

function BuilderInner() {
  const router = useRouter();
  const params = useSearchParams();
  const paperId = params.get("paperId");

  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [region, setRegion] = useState<"PK" | "GCC">("PK");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [bank, setBank] = useState<QuestionDTO[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState("");
  const [autoCount, setAutoCount] = useState(6);
  const [title, setTitle] = useState("Untitled paper");
  const [medium, setMedium] = useState<Medium>("dual_en_ur");
  const [layoutMode, setLayoutMode] = useState<"1-P" | "2-P">("1-P");
  const [watermark, setWatermark] = useState("MIQYAS PRO");
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [showOmr, setShowOmr] = useState(true);
  const [marginMm, setMarginMm] = useState(12);
  const [savedId, setSavedId] = useState<string | null>(paperId);
  const [dirty, setDirty] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [message, setMessage] = useState("");
  const [instituteName, setInstituteName] = useState("Miqyas Demo Academy");
  const [syllabusTag, setSyllabusTag] = useState("");
  const [profiles, setProfiles] = useState<{ slug: string; nameEn: string; curriculumId?: string }[]>([]);
  const [excludeSmartCuts, setExcludeSmartCuts] = useState(false);
  const [setCount, setSetCount] = useState(4);
  const [activeSet, setActiveSet] = useState<PaperSetLabel>("A");
  const [orPairing, setOrPairing] = useState(false);
  const [answerSpace, setAnswerSpace] = useState("normal");
  const [twoUp, setTwoUp] = useState(false);
  const [showRubric, setShowRubric] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [converted, setConverted] = useState<Record<string, "short" | "long">>({});

  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const items = (d.catalog ?? []) as CatalogCurriculum[];
        setCatalog(items);
        if (paperId) return;
        const ptb = items.find((c) => c.slug === "ptb");
        const grade = ptb?.grades[0];
        const physics = grade?.subjects.find((s) => s.slug === "physics");
        if (ptb && grade && physics) {
          setRegion("PK");
          setCurriculumId(ptb.id);
          setGradeId(grade.id);
          setSubjectId(physics.id);
          setChapterIds(physics.chapters.map((ch) => ch.id));
          setTitle("PTB Class 9 Physics Dual-Medium Test");
          setMedium("dual_en_ur");
        }
      });
    fetch("/api/syllabi")
      .then((r) => r.json())
      .then((d) => setProfiles((d.profiles ?? []).map((p: { slug: string; nameEn: string; curriculumId?: string }) => ({ slug: p.slug, nameEn: p.nameEn, curriculumId: p.curriculumId }))));
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.instituteName) setInstituteName(d.user.instituteName);
      });
    fetch("/api/branding")
      .then((r) => r.json())
      .then((d) => {
        if (d.branding?.nameEn) setInstituteName(d.branding.nameEn);
        if (d.branding?.watermarkText) setWatermark(d.branding.watermarkText);
      })
      .catch(() => undefined);
  }, [paperId]);

  useEffect(() => {
    if (!paperId) return;
    fetch(`/api/papers/${paperId}`)
      .then((r) => r.json())
      .then((d) => {
        const p = d.paper;
        if (!p) return;
        setSavedId(p.id);
        setTitle(p.title);
        setCurriculumId(p.curriculumId);
        setSubjectId(p.subjectId);
        setMedium(p.medium);
        setLayoutMode(p.layoutMode);
        setWatermark(p.watermarkText ?? "");
        setShowAnswerKey(p.showAnswerKey);
        setShowOmr(p.showOmrSheet);
        setSelected((p.questions ?? []).map((q: QuestionDTO) => q.id));
        setBank(p.questions ?? []);
        setDirty(false);
      });
  }, [paperId]);

  const curricula = catalog.filter((c) => c.region === region);
  const curriculum = catalog.find((c) => c.id === curriculumId);
  const grade = curriculum?.grades.find((g) => g.id === gradeId);
  const subject = grade?.subjects.find((s) => s.id === subjectId);

  useEffect(() => {
    if (!chapterIds.length) {
      setBank([]);
      return;
    }
    const qs = new URLSearchParams({ chapterIds: chapterIds.join(",") });
    if (difficulty) qs.set("difficulty", difficulty);
    if (syllabusTag) qs.set("syllabusTag", syllabusTag);
    fetch(`/api/questions?${qs}`)
      .then((r) => r.json())
      .then((d) => {
        const items = (d.questions ?? []) as QuestionDTO[];
        setBank(items);
        setSelected((prev) => (prev.length ? prev : items.filter((q) => q.questionType === "mcq").slice(0, 6).map((q) => q.id)));
      });
  }, [chapterIds, difficulty, syllabusTag]);

  const selectedQuestions = useMemo(() => {
    const map = new Map(bank.map((q) => [q.id, q]));
    return selected.map((id) => map.get(id)).filter(Boolean) as QuestionDTO[];
  }, [bank, selected]);

  const previewQuestions = useMemo(() => {
    const withTypes = selectedQuestions.map((q) => ({
      ...q,
      displayType: converted[q.id] ?? q.questionType,
    }));
    return buildPaperSet(withTypes, activeSet, savedId ?? title);
  }, [selectedQuestions, converted, activeSet, savedId, title]);

  const totalMarks = selectedQuestions.reduce((s, q) => s + q.marks, 0);

  function markDirty() {
    setDirty(true);
  }

  function autoPick() {
    const pool = bank.filter((q) => !difficulty || q.difficulty === difficulty);
    const picked = pool.slice(0, autoCount).map((q) => q.id);
    setSelected(picked);
    markDirty();
  }

  async function generateByBlueprint(slug = syllabusTag) {
    if (!slug) {
      setMessage("Select a syllabus / ALP profile first.");
      return;
    }
    const res = await fetch("/api/syllabi/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, chapterIds, subjectId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Blueprint generation failed");
      return;
    }
    setSelected(data.questionIds ?? []);
    if (data.questions?.length) {
      setBank((prev) => {
        const map = new Map(prev.map((q) => [q.id, q]));
        for (const q of data.questions) map.set(q.id, q);
        return Array.from(map.values());
      });
    }
    markDirty();
    setMessage(`Loaded pairing scheme ${slug}: ${data.questionIds?.length ?? 0} questions.`);
  }

  async function savePaper() {
    if (!curriculumId || !subjectId || !selected.length) {
      setMessage("Choose curriculum, subject and at least one question.");
      return;
    }
    const payload = {
      title,
      curriculumId,
      subjectId,
      medium,
      layoutMode,
      watermarkText: watermark,
      showAnswerKey,
      showOmrSheet: showOmr,
      questionIds: selected,
      headerJson: { institute: instituteName },
      setCount,
      orPairing,
      answerSpace,
      twoUp,
      showRubric,
      showQr,
      studioJson: { converted },
    };
    const res = await fetch(savedId ? `/api/papers/${savedId}` : "/api/papers", {
      method: savedId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Save failed");
      return;
    }
    const id = data.paper.id as string;
    setSavedId(id);
    setDirty(false);
    setMessage("Paper saved.");
    router.replace(`/builder?paperId=${id}`);
  }

  async function publishMock() {
    if (!savedId) {
      setMessage("Save the paper before publishing a mock exam.");
      return;
    }
    const res = await fetch(`/api/papers/${savedId}/publish-mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ durationMinutes: 30 }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Publish failed");
      return;
    }
    setMessage(`Mock published. Access code ${data.mockExam.accessCode}`);
  }

  const controls = (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["PK", "GCC"] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              setRegion(r);
              setCurriculumId("");
              setGradeId("");
              setSubjectId("");
              setChapterIds([]);
              markDirty();
            }}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold ${
              region === r ? "btn-primary" : "btn-ghost"
            }`}
          >
            {r === "PK" ? "Pakistan Boards" : "GCC Exams"}
          </button>
        ))}
      </div>
      <label className="block text-sm">
        Curriculum
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={curriculumId}
          onChange={(e) => {
            setCurriculumId(e.target.value);
            setGradeId("");
            setSubjectId("");
            setChapterIds([]);
            markDirty();
          }}
        >
          <option value="">Select</option>
          {curricula.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Grade / Track
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={gradeId}
          onChange={(e) => {
            setGradeId(e.target.value);
            setSubjectId("");
            setChapterIds([]);
          }}
        >
          <option value="">Select</option>
          {curriculum?.grades.map((g) => (
            <option key={g.id} value={g.id}>
              {g.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Subject
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={subjectId}
          onChange={(e) => {
            setSubjectId(e.target.value);
            setChapterIds([]);
            markDirty();
          }}
        >
          <option value="">Select</option>
          {grade?.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Syllabus / ALP filter
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={syllabusTag}
          onChange={(e) => {
            setSyllabusTag(e.target.value);
            setSelected([]);
          }}
        >
          <option value="">All Syllabus</option>
          {profiles
            .filter((p) => {
              if (curriculumId && p.curriculumId && p.curriculumId !== curriculumId) return false;
              const gradeSlug = grade?.slug;
              const subjectSlug = subject?.slug;
              if (gradeSlug && (p.slug.includes(`-${gradeSlug}-`) || p.slug.includes(`pectaa-${gradeSlug}-`) || p.slug.includes(`ptb-${gradeSlug}-`))) {
                if (subjectSlug && !p.slug.includes(subjectSlug) && !p.slug.includes(subjectSlug.replace("mathematics", "math"))) return false;
                return true;
              }
              if (gradeSlug && (p.slug.includes("pectaa-") || p.slug.includes("ptb-9-") || p.slug.includes("ptb-10-") || p.slug.includes("ptb-11-") || p.slug.includes("ptb-12-"))) return false;
              if (gradeSlug && gradeSlug !== "9" && (p.slug === "ptb-pairing-2026" || p.slug === "ptb-alp-2026")) return false;
              return true;
            })
            .map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.nameEn}
            </option>
          ))}
        </select>
      </label>
      <div>
        <p className="mb-2 text-sm font-medium">Chapters</p>
        <div className="max-h-40 space-y-1 overflow-auto rounded-xl border p-2">
          {subject?.chapters.map((ch) => (
            <label key={ch.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={chapterIds.includes(ch.id)}
                onChange={(e) => {
                  setChapterIds((prev) =>
                    e.target.checked ? [...prev, ch.id] : prev.filter((id) => id !== ch.id),
                  );
                }}
              />
              {ch.nameEn}
              {ch.smartSyllabusStatus && ch.smartSyllabusStatus !== "included" ? (
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${ch.smartSyllabusStatus === "partial" ? "smart-badge-partial" : "smart-badge-excluded"}`}>
                  {ch.smartSyllabusStatus === "partial" ? "Partly Excluded" : "Excluded"}
                </span>
              ) : (
                <span className="smart-badge-included rounded-full px-2 py-0.5 text-[10px]">In 2027</span>
              )}
            </label>
          ))}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={excludeSmartCuts}
          onChange={(e) => {
            const on = e.target.checked;
            setExcludeSmartCuts(on);
            if (on && subject) {
              setChapterIds(subject.chapters.filter((ch) => ch.smartSyllabusStatus !== "excluded").map((ch) => ch.id));
            }
          }}
        />
        Exclude Smart Syllabus 2027 Cuts
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          Difficulty
          <select
            className="mt-1 w-full rounded-xl px-3 py-2"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option value="">Any</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label className="text-sm">
          Auto-pick count
          <input
            type="number"
            min={1}
            className="mt-1 w-full rounded-xl px-3 py-2"
            value={autoCount}
            onChange={(e) => setAutoCount(Number(e.target.value))}
          />
        </label>
      </div>
          <button type="button" onClick={autoPick} className="btn-ghost w-full py-2 text-sm">
            Auto-pick questions
          </button>
          <button type="button" onClick={() => generateByBlueprint()} className="btn-primary w-full py-2 text-sm">
            Auto-Generate by Blueprint
          </button>
          <button
            type="button"
            onClick={() => {
              const pairing =
                profiles.find((p) => p.slug === syllabusTag) ||
                profiles.find((p) => /pairing|2027|fbise|qudurat/.test(p.slug));
              if (pairing) setSyllabusTag(pairing.slug);
              generateByBlueprint(pairing?.slug ?? syllabusTag);
            }}
            className="btn-emerald w-full py-2 text-sm"
          >
            Load Pairing Scheme
          </button>
      <div className="max-h-56 space-y-2 overflow-auto rounded-xl border p-2">
        {bank.map((q) => (
          <label key={q.id} className="flex items-start gap-2 text-xs">
            <input
              type="checkbox"
              checked={selected.includes(q.id)}
              onChange={(e) => {
                setSelected((prev) =>
                  e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id),
                );
                markDirty();
              }}
            />
            <span>
              <BidiMath text={q.stemEn} />
            </span>
          </label>
        ))}
      </div>
      <label className="block text-sm">
        Paper title
        <input
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            markDirty();
          }}
        />
      </label>
      <label className="block text-sm">
        Medium
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={medium}
          onChange={(e) => {
            setMedium(e.target.value as Medium);
            markDirty();
          }}
        >
          <option value="en">English</option>
          <option value="ur">Urdu</option>
          <option value="ar">Arabic</option>
          <option value="dual_en_ur">Dual EN + UR</option>
          <option value="dual_en_ar">Dual EN + AR</option>
        </select>
      </label>
      <label className="block text-sm">
        Layout
        <select
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={layoutMode}
          onChange={(e) => {
            setLayoutMode(e.target.value as "1-P" | "2-P");
            markDirty();
          }}
        >
          <option value="1-P">1-P</option>
          <option value="2-P">2-P</option>
        </select>
      </label>
      <label className="block text-sm">
        Watermark
        <input
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={watermark}
          onChange={(e) => {
            setWatermark(e.target.value);
            markDirty();
          }}
        />
      </label>
      <label className="block text-sm">
        Margins (mm)
        <input
          type="number"
          className="mt-1 w-full rounded-xl px-3 py-2"
          value={marginMm}
          onChange={(e) => setMarginMm(Number(e.target.value))}
        />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showAnswerKey}
          onChange={(e) => {
            setShowAnswerKey(e.target.checked);
            markDirty();
          }}
        />
        Show answer key
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={showOmr}
          onChange={(e) => {
            setShowOmr(e.target.checked);
            markDirty();
          }}
        />
        Include OMR sheet
      </label>
      <label className="block text-sm">
        Paper sets
        <select className="mt-1 w-full rounded-xl px-3 py-2" value={setCount} onChange={(e) => setSetCount(Number(e.target.value))}>
          <option value={1}>Set A only</option>
          <option value={2}>Sets A–B</option>
          <option value={3}>Sets A–C</option>
          <option value={4}>Sets A–D</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={orPairing} onChange={(e) => setOrPairing(e.target.checked)} />
        OR-pair subjective questions
      </label>
      <label className="block text-sm">
        Answer space style
        <select className="mt-1 w-full rounded-xl px-3 py-2" value={answerSpace} onChange={(e) => setAnswerSpace(e.target.value)}>
          <option value="normal">Normal</option>
          <option value="ruled">Ruled Lines</option>
          <option value="boxes">Boxes</option>
          <option value="shaded">Shaded</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={twoUp} onChange={(e) => setTwoUp(e.target.checked)} />
        2-Up double print
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showRubric} onChange={(e) => setShowRubric(e.target.checked)} />
        Marking rubric
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} />
        QR code on paper
      </label>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Paper builder</p>
          <h1 className="text-2xl font-bold text-white">Interactive exam paper</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty ? (
            <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-100">
              Unsaved changes
            </span>
          ) : savedId ? (
            <span className="rounded-full border border-emerald-300/40 bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-100">
              Saved
            </span>
          ) : null}
          <button
            type="button"
            className="btn-ghost px-3 py-2 text-sm lg:hidden"
            onClick={() => setDrawer(true)}
          >
            Paper design
          </button>
          <button type="button" onClick={savePaper} className="btn-primary px-4 py-2 text-sm">
            Save Paper
          </button>
          <button type="button" onClick={publishMock} className="btn-emerald px-4 py-2 text-sm">
            Publish as Online Mock Exam
          </button>
          {savedId ? (
            <>
              <a
                href={`/api/papers/${savedId}/export/docx`}
                className="btn-ghost px-3 py-2 text-sm"
              >
                DOCX
              </a>
              <a
                href={`/papers/${savedId}/print`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost px-3 py-2 text-sm"
              >
                Print / PDF
              </a>
            </>
          ) : null}
        </div>
      </div>
      {message ? <p className="glass-panel px-3 py-2 text-sm text-slate-100">{message}</p> : null}

      <div className="grid gap-5 xl:grid-cols-[340px_1fr]">
        <aside className="glass-panel hidden p-4 xl:block">
          {controls}
        </aside>
        <div className="glass-panel overflow-hidden p-3 sm:p-6">
          <div className="mb-3 flex flex-wrap gap-2">
            {SET_LABELS.slice(0, setCount).map((label) => (
              <button
                key={label}
                type="button"
                onClick={() => setActiveSet(label)}
                className={activeSet === label ? "btn-primary px-3 py-1 text-sm" : "btn-ghost px-3 py-1 text-sm"}
              >
                Set {label}
              </button>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {selectedQuestions
              .filter((q) => q.questionType !== "mcq")
              .map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className="btn-ghost px-2 py-1 text-xs"
                  onClick={() =>
                    setConverted((prev) => ({
                      ...prev,
                      [q.id]: (prev[q.id] ?? q.questionType) === "short" ? "long" : "short",
                    }))
                  }
                >
                  Convert {q.questionType} ↔ {converted[q.id] ?? q.questionType}
                </button>
              ))}
          </div>
          <ScaledPreview>
            <PaperPreview
              instituteName={instituteName}
              title={title}
              subtitle={`${curriculum?.nameEn ?? ""} ${subject?.nameEn ?? ""}`}
              medium={medium}
              layoutMode={layoutMode}
              watermarkText={watermark}
              showAnswerKey={showAnswerKey}
              showOmrSheet={showOmr}
              totalMarks={totalMarks}
              questions={previewQuestions}
              marginMm={marginMm}
              setLabel={activeSet}
              qrValue={showQr ? `${typeof window !== "undefined" ? window.location.origin : ""}/practice` : undefined}
              orPairing={orPairing}
              answerSpace={answerSpace}
              twoUp={twoUp}
              showRubric={showRubric}
              showAnswerKeySheet={showAnswerKey}
            />
          </ScaledPreview>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 xl:hidden">
          <button className="absolute inset-0 bg-slate-950/70" onClick={() => setDrawer(false)} />
          <div className="glass-drawer absolute right-0 top-0 h-full w-full overflow-auto p-4">
            <div className="mb-3 flex items-center justify-between">
              <strong>Paper design</strong>
              <button type="button" onClick={() => setDrawer(false)}>
                Close
              </button>
            </div>
            {controls}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BuilderPage() {
  return (
    <Suspense fallback={<p>Loading builder…</p>}>
      <BuilderInner />
    </Suspense>
  );
}
