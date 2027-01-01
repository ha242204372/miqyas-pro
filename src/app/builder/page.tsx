"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClassShelf } from "@/components/coverage/ClassShelf";
import { ManualPickPanel, type TrayItem } from "@/components/builder/ManualPickPanel";
import { ReportQuestionButton } from "@/components/reports/ReportQuestion";
import { PaperPreview } from "@/components/PaperPreview";
import { ScaledPreview } from "@/components/ScaledPreview";
import { BidiMath } from "@/components/BidiMath";
import { englishCopy } from "@/lib/english-copy";
import type { CatalogCurriculum, Medium, QuestionDTO } from "@/lib/types";
import { MCQ_MAX, MCQ_MIN } from "@/lib/builder-limits";
import { manualContinueMessage } from "@/lib/manual-selection";
import {
  chapterCounts,
  emptyTypeCounts,
  formatChapterCountChip,
  mcqsExceedAvailable,
  setsPossibleWithoutRepeating,
  sumSelectedChapterCounts,
  type ChapterAvailability,
} from "@/lib/builder-availability";
import { buildPaperSet, SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";
import { buildEsheetHref } from "@/lib/esheet-query";
import Link from "next/link";
import "@/app/gap-screens.css";

type Profile = {
  slug: string;
  nameEn: string;
  curriculumId?: string;
  profileType?: string;
  rulesJson?: {
    counts?: { mcq?: number; short?: number; long?: number };
    smartRows?: { chapterNo: number; chapterTitle: string; status: string }[];
    pairingRows?: { chapterNo: number; chapterTitle: string; mcq: number; short: number; longSlot: string }[];
  };
};

const STEPS = [
  [1, "Target & Syllabus"],
  [2, "Smart Assemble & Swap"],
  [3, "Multi-Output Studio"],
] as const;

function profileMatches(profile: Profile, curriculumId: string, gradeSlug?: string, subjectSlug?: string) {
  if (curriculumId && profile.curriculumId && profile.curriculumId !== curriculumId) return false;
  if (gradeSlug && (profile.slug.includes(`-${gradeSlug}-`) || profile.slug.includes(`pectaa-${gradeSlug}-`) || profile.slug.includes(`ptb-${gradeSlug}-`))) {
    if (subjectSlug && !profile.slug.includes(subjectSlug) && !profile.slug.includes(subjectSlug.replace("mathematics", "math"))) return false;
    return true;
  }
  if (gradeSlug && (profile.slug.includes("pectaa-") || profile.slug.includes("ptb-9-") || profile.slug.includes("ptb-10-") || profile.slug.includes("ptb-11-") || profile.slug.includes("ptb-12-"))) return false;
  if (gradeSlug && gradeSlug !== "9" && (profile.slug === "ptb-pairing-2026" || profile.slug === "ptb-alp-2026")) return false;
  return Boolean(gradeSlug);
}

const PAPER_MAX = { short: 24, long: 10 };

function BuilderInner() {
  const router = useRouter();
  const params = useSearchParams();
  const paperId = params.get("paperId");

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [catalog, setCatalog] = useState<CatalogCurriculum[]>([]);
  const [region, setRegion] = useState<"PK" | "GCC">("PK");
  const [curriculumId, setCurriculumId] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [chapterIds, setChapterIds] = useState<string[]>([]);
  const [bank, setBank] = useState<QuestionDTO[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [included, setIncluded] = useState<string[]>([]);
  const [pinned, setPinned] = useState<string[]>([]);
  const [counts, setCounts] = useState({ mcq: 20, short: 0, long: 0 });
  const [poolCounts, setPoolCounts] = useState({ mcq: 0, short: 0, long: 0 });
  const [chapterAvailability, setChapterAvailability] = useState<ChapterAvailability>({});
  const mcqOutOfRange = counts.mcq < MCQ_MIN || counts.mcq > MCQ_MAX;
  const [title, setTitle] = useState("Untitled paper");
  const [medium, setMedium] = useState<Medium>("dual_en_ur");
  const [layoutMode, setLayoutMode] = useState<"1-P" | "2-P">("1-P");
  const [watermark, setWatermark] = useState("MIQYAS PRO");
  const [showAnswerKey, setShowAnswerKey] = useState(false);
  const [answerKeyOnly, setAnswerKeyOnly] = useState(false);
  const [showOmr, setShowOmr] = useState(true);
  const [savedId, setSavedId] = useState<string | null>(paperId);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState("");
  const [instituteName, setInstituteName] = useState("Miqyas Demo Academy");
  const [instituteAddress, setInstituteAddress] = useState("Lahore, Pakistan");
  const [logoData, setLogoData] = useState<string | null>("/logo.svg");
  const [syllabusTag, setSyllabusTag] = useState("");
  const [syllabusFallback, setSyllabusFallback] = useState(false);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [presetName, setPresetName] = useState("");
  const [setCount, setSetCount] = useState(4);
  const [activeSet, setActiveSet] = useState<PaperSetLabel>("A");
  const orPairing = false;
  const answerSpace = "normal";
  const twoUp = false;
  const showQr = true;
  const [durationMinutes, setDurationMinutes] = useState("");
  const [mockLink, setMockLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [filled, setFilled] = useState({ mcq: 0, short: 0, long: 0 });
  const [signedIn, setSignedIn] = useState(false);
  const [quotaNote, setQuotaNote] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState<"auto" | "manual">("auto");
  const [manualItems, setManualItems] = useState<TrayItem[]>([]);
  const [sectionLabel, setSectionLabel] = useState("Section A: MCQs");
  const [attemptN, setAttemptN] = useState(20);

  function applyQuotaFromDownload(res: Response) {
    const raw = res.headers.get("X-Free-Papers-Remaining");
    if (raw === null || raw === "") return;
    const remaining = Number(raw);
    if (!Number.isFinite(remaining)) return;
    setQuotaNote(`${remaining} free paper${remaining === 1 ? "" : "s"} left today`);
  }
  const [freeWatermark, setFreeWatermark] = useState(false);

  useEffect(() => {
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const items = (d.catalog ?? []) as CatalogCurriculum[];
        setCatalog(items);
        if (paperId) return;
        const readyBoard = params.get("readyBoard");
        const readyClass = params.get("readyClass");
        const readySubject = params.get("readySubject");
        const readyPaper = params.get("readyPaper");
        if (readyBoard && readyClass && readySubject && readyPaper) {
          const curriculum = items.find((item) => item.slug === readyBoard);
          const grade = curriculum?.grades.find((item) => item.slug === readyClass.replace(/-(st|nd|rd|th)-class$/, "") || item.slug === readyClass);
          const subject = grade?.subjects.find((item) => item.slug === readySubject);
          if (curriculum && grade && subject) {
            setRegion(curriculum.region);
            setCurriculumId(curriculum.id);
            setGradeId(grade.id);
            setSubjectId(subject.id);
            fetch(`/api/public/ready-papers/paper?board=${readyBoard}&class=${readyClass}&subject=${readySubject}&paper=${readyPaper}`)
              .then((r) => r.json())
              .then((data) => {
                const questions = (data.paper?.questions ?? []) as QuestionDTO[];
                if (!questions.length) return;
                setBank(questions);
                const ids = questions.map((question) => question.id);
                setSelected(ids);
                setIncluded(ids);
                setChapterIds([...new Set(questions.map((question) => question.chapterId))]);
                setTitle(data.paper.title ?? `${subject.nameEn} ready paper`);
                setStep(2);
              });
            return;
          }
        }
        const ptb = items.find((c) => c.slug === "ptb");
        const grade = ptb?.grades.find((g) => g.slug === "9") ?? ptb?.grades[0];
        const biology = grade?.subjects.find((s) => s.slug === "biology") ?? grade?.subjects[0];
        if (ptb && grade && biology) {
          setRegion("PK");
          setCurriculumId(ptb.id);
          setGradeId(grade.id);
          setSubjectId(biology.id);
          setChapterIds(biology.chapters.filter((ch) => ch.smartSyllabusStatus !== "excluded").map((ch) => ch.id));
          setTitle(`PTB ${grade.nameEn} ${biology.nameEn}`);
        }
      });
    fetch("/api/syllabi")
      .then((r) => r.json())
      .then((d) => setProfiles(d.profiles ?? []));
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        const user = d.user;
        setSignedIn(Boolean(user));
        setRole(user?.role ?? null);
        return fetch(user ? "/api/branding" : "/api/public/branding");
      })
      .then((r) => r.json())
      .then((d) => {
        if (d.branding?.nameEn) setInstituteName(d.branding.nameEn);
        if (d.branding?.address) setInstituteAddress(d.branding.address);
        if (d.branding?.logoData) setLogoData(d.branding.logoData);
        if (d.branding?.watermarkText) setWatermark(d.branding.watermarkText);
      })
      .catch(() => undefined);
    fetch("/api/builder/quota")
      .then((r) => r.json())
      .then((d) => {
        setFreeWatermark(Boolean(d.watermark));
        if (d.paidPlan) setQuotaNote("");
        else if (typeof d.remaining === "number") setQuotaNote(`${d.remaining} free paper${d.remaining === 1 ? "" : "s"} left today`);
      })
      .catch(() => undefined);
  }, [paperId, params]);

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
        const savedDuration = paperDurationMinutes(p.studioJson);
        setDurationMinutes(savedDuration ? String(savedDuration) : "");
        const loadedIds = (p.questions ?? []).map((q: QuestionDTO) => q.id);
        setSelected(loadedIds);
        setIncluded(loadedIds);
        setBank(p.questions ?? []);
        const loadedChapters = [...new Set(((p.questions ?? []) as QuestionDTO[]).map((q) => q.chapterId).filter((id): id is string => Boolean(id)))];
        if (loadedChapters.length) setChapterIds(loadedChapters);
        const studio = (p.studioJson ?? {}) as {
          selectionMode?: "auto" | "manual";
          sections?: { label?: string; attemptN?: number; items?: { questionId: string; marks: number }[] }[];
        };
        if (studio.selectionMode === "manual") {
          setSelectionMode("manual");
          const section = studio.sections?.[0];
          if (section?.label) setSectionLabel(section.label);
          if (section?.attemptN) setAttemptN(section.attemptN);
          const marks = new Map((section?.items ?? []).map((item) => [item.questionId, item.marks]));
          const loaded = ((p.questions ?? []) as (QuestionDTO & { marksOverride?: number | null })[]).map((question) => ({
            ...question,
            marks: marks.get(question.id) ?? question.marksOverride ?? question.marks,
          }));
          setManualItems(loaded);
        }
        setStep(3);
        setDirty(false);
      });
  }, [paperId]);

  const curricula = catalog.filter((c) => c.region === region);
  const curriculum = catalog.find((c) => c.id === curriculumId);
  const grade = curriculum?.grades.find((g) => g.id === gradeId) ?? curriculum?.grades.find((g) => g.subjects.some((s) => s.id === subjectId));
  const subject = grade?.subjects.find((s) => s.id === subjectId);
  const matchingProfiles = profiles.filter((p) => profileMatches(p, curriculumId, grade?.slug, subject?.slug));
  const pairingProfile = matchingProfiles.find((p) => (p.rulesJson?.counts?.mcq ?? 0) > 0 || (p.rulesJson?.pairingRows?.length ?? 0) > 0);
  const alpProfile = matchingProfiles.find((p) => (p.rulesJson?.smartRows?.length ?? 0) > 0);

  useEffect(() => {
    if (!chapterIds.length) {
      if (!paperId) setBank([]);
      return;
    }
    const qs = new URLSearchParams({ chapterIds: chapterIds.join(","), limit: "2000" });
    if (subjectId) qs.set("subjectId", subjectId);
    fetch(`/api/questions?${qs}`)
      .then((r) => r.json())
      .then((d) => {
        const fetched = (d.questions ?? []) as QuestionDTO[];
        setBank((prev) => {
          if (!paperId) return fetched;
          const map = new Map(fetched.map((q) => [q.id, q]));
          for (const question of prev) {
            if (!map.has(question.id)) map.set(question.id, question);
          }
          return [...map.values()];
        });
      });
  }, [chapterIds, subjectId, paperId]);

  useEffect(() => {
    if (!curriculumId || !subjectId) {
      setChapterAvailability({});
      return;
    }
    const qs = new URLSearchParams({ curriculumId, subjectId, medium });
    let cancelled = false;
    fetch(`/api/builder/availability?${qs}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setChapterAvailability((data.chapters ?? {}) as ChapterAvailability);
      })
      .catch(() => {
        if (!cancelled) setChapterAvailability({});
      });
    return () => {
      cancelled = true;
    };
  }, [curriculumId, subjectId, medium]);

  const selectedAvailability = useMemo(
    () => (chapterIds.length ? sumSelectedChapterCounts(chapterAvailability, chapterIds) : emptyTypeCounts()),
    [chapterAvailability, chapterIds],
  );
  const setsPossible = setsPossibleWithoutRepeating(selectedAvailability.mcq, counts.mcq);
  const mcqExceedsAvailable = mcqsExceedAvailable(counts.mcq, selectedAvailability.mcq);

  useEffect(() => {
    setPoolCounts(selectedAvailability);
  }, [selectedAvailability]);

  useEffect(() => {
    if (!chapterIds.length) return;
    setCounts((prev) => ({
      mcq: Math.min(MCQ_MAX, Math.max(MCQ_MIN, prev.mcq || MCQ_MIN)),
      short: Math.min(prev.short, Math.min(PAPER_MAX.short, poolCounts.short || PAPER_MAX.short)),
      long: Math.min(prev.long, Math.min(PAPER_MAX.long, poolCounts.long || PAPER_MAX.long)),
    }));
  }, [chapterIds.length, poolCounts]);

  const selectedQuestions = useMemo(() => {
    const map = new Map(bank.map((q) => [q.id, q]));
    return selected.map((id) => map.get(id)).filter(Boolean) as QuestionDTO[];
  }, [bank, selected]);
  const includedSet = useMemo(() => new Set(included), [included]);
  const printQuestions = useMemo(
    () => selectedQuestions.filter((q) => includedSet.has(q.id)),
    [selectedQuestions, includedSet],
  );
  const printIds = useMemo(() => printQuestions.map((q) => q.id), [printQuestions]);
  const noneChecked = selectedQuestions.length > 0 && printQuestions.length === 0;

  const previewQuestions = useMemo(() => buildPaperSet(printQuestions, activeSet, savedId ?? title), [printQuestions, activeSet, savedId, title]);
  const totalMarks = printQuestions.reduce((s, q) => s + q.marks, 0);
  const difficultyBalance = {
    easy: printQuestions.filter((q) => q.difficulty === "easy").length,
    medium: printQuestions.filter((q) => q.difficulty === "medium").length,
    hard: printQuestions.filter((q) => q.difficulty === "hard").length,
  };
  const duplicateGuard = new Set(selected).size === selected.length;
  const smartCoverage = printQuestions.length
    ? Math.round((printQuestions.filter((q) => q.smartSyllabus2027 || q.smartSyllabusStatus !== "excluded").length / printQuestions.length) * 100)
    : 0;

  function toggleIncluded(id: string, checked: boolean) {
    setIncluded((prev) => (checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id)));
    markDirty();
  }

  function markDirty() {
    setDirty(true);
  }

  function applyOfficialPreset() {
    if (!subject) return;
    const smartRows = alpProfile?.rulesJson?.smartRows ?? [];
    const included = subject.chapters.filter((ch) => {
      const row = smartRows.find((item) => item.chapterTitle && (ch.nameEn.toLowerCase().includes(item.chapterTitle.toLowerCase()) || item.chapterTitle.toLowerCase().includes(ch.nameEn.toLowerCase())));
      if (row) return row.status !== "excluded";
      return ch.smartSyllabusStatus !== "excluded";
    });
    const nextCounts = pairingProfile?.rulesJson?.counts;
    const presetMcq = nextCounts?.mcq || MCQ_MIN;
    const mcq = Math.min(MCQ_MAX, Math.max(MCQ_MIN, presetMcq));
    setChapterIds(included.map((ch) => ch.id));
    const short = Math.min(PAPER_MAX.short, nextCounts?.short || 0);
    const long = Math.min(PAPER_MAX.long, nextCounts?.long || 0);
    setCounts({
      mcq,
      short,
      long,
    });
    setSyllabusTag(pairingProfile?.slug || alpProfile?.slug || "");
    setPresetName(pairingProfile?.nameEn || alpProfile?.nameEn || "Official ALP / Smart Syllabus 2027");
    setTitle(`${curriculum?.nameEn ?? "Board"} ${grade?.nameEn ?? ""} ${subject.nameEn}`.trim());
    setSelected([]);
    setIncluded([]);
    setPinned([]);
    markDirty();
    const presetNote = presetMcq < MCQ_MIN ? ` MCQs raised to ${MCQ_MIN} to meet the 20–100 MCQ rule.` : presetMcq > MCQ_MAX ? ` MCQs limited to ${MCQ_MAX}.` : "";
    setMessage(`Applied ${pairingProfile?.nameEn || alpProfile?.nameEn || "official preset"}: ${included.length} chapters, ${mcq} MCQ / ${short} short / ${long} long.${presetNote}`);
  }

  async function assemble(keepPinned = true) {
    if (counts.mcq < MCQ_MIN || counts.mcq > MCQ_MAX) {
      setMessage("MCQs must be between 20 and 100");
      return;
    }
    setBusy(true);
    const res = await fetch("/api/builder/assemble", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectId,
        chapterIds,
        syllabusTag,
        counts,
        pinnedIds: keepPinned ? pinned : [],
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setMessage(data.error ?? "Assembly failed");
      return;
    }
    const questions = (data.questions ?? []) as QuestionDTO[];
    setBank((prev) => {
      const map = new Map(prev.map((q) => [q.id, q]));
      for (const q of questions) map.set(q.id, q);
      return Array.from(map.values());
    });
    const assembledIds = questions.map((q) => q.id);
    setSelected(assembledIds);
    setIncluded(assembledIds);
    setFilled(data.filled ?? { mcq: 0, short: 0, long: 0 });
    setSyllabusFallback(Boolean(data.syllabusFallback));
    markDirty();
    const applied = data.counts ?? counts;
    if (data.counts) setCounts(data.counts);
    const shortfall = (data.filled?.mcq ?? 0) < applied.mcq || (data.filled?.short ?? 0) < applied.short || (data.filled?.long ?? 0) < applied.long;
    const clampNote = data.clamped ? " Short and long counts were limited to the paper maximum and the questions available in the selected chapters." : "";
    const poolNote = (data.filled?.mcq ?? 0) < applied.mcq ? ` The selected chapters have only ${data.filled?.mcq ?? 0} MCQs available.` : "";
    setMessage(`Assembled ${questions.length} questions. Filled ${data.filled?.mcq ?? 0}/${applied.mcq} MCQ, ${data.filled?.short ?? 0}/${applied.short} short, ${data.filled?.long ?? 0}/${applied.long} long.${shortfall ? " Some requested types are not in the selected chapters yet." : ""}${poolNote}${clampNote}`);
  }

  async function swapQuestion(question: QuestionDTO) {
    const res = await fetch("/api/builder/swap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: question.id, selectedIds: selected, syllabusTag }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Swap failed");
      return;
    }
    const next = data.question as QuestionDTO;
    setBank((prev) => (prev.some((q) => q.id === next.id) ? prev : [...prev, next]));
    setSelected((prev) => prev.map((id) => (id === question.id ? next.id : id)));
    setIncluded((prev) => prev.map((id) => (id === question.id ? next.id : id)));
    setPinned((prev) => prev.filter((id) => id !== question.id));
    markDirty();
    setMessage("Swapped in an unused question from the same chapter and type.");
  }

  async function savePaper() {
    if (!signedIn) {
      setMessage("Sign in to save this paper.");
      router.push("/login?next=/builder");
      return null;
    }
    if (!curriculumId || !subjectId || !printIds.length) {
      setMessage(selected.length ? "Select at least one question for the final paper." : "Choose curriculum, subject and at least one question.");
      return null;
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
      questionIds: printIds,
      headerJson: {
        institute: instituteName,
        classLabel: (grade?.nameEn ?? "").replace(/^Class\s+/i, ""),
        subjectLabel: subject?.nameEn ?? "",
      },
      setCount,
      orPairing,
      answerSpace,
      twoUp,
      showQr,
      marksById: Object.fromEntries(
        (selectionMode === "manual" ? manualItems : printQuestions).map((question) => [question.id, question.marks]),
      ),
      studioJson: {
        durationMinutes: paperDurationMinutes({ durationMinutes }),
        selectionMode,
        sections: [
          {
            label: sectionLabel,
            attemptN,
            items: (selectionMode === "manual" ? manualItems : printQuestions).map((question, index) => ({
              questionId: question.id,
              marks: question.marks,
              order: index,
            })),
          },
        ],
      },
    };
    const save = (body: typeof payload) =>
      fetch(savedId ? `/api/papers/${savedId}` : "/api/papers", {
        method: savedId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const res = await save(payload);
    const data = await res.json().catch(() => ({ error: "Save failed" }));
    if (!res.ok) {
      setMessage(data.error ?? "Save failed");
      return null;
    }
    const id = data.paper.id as string;
    const savedTitle = (data.paper.title as string) || title;
    if (savedTitle !== title) setTitle(savedTitle);
    setSavedId(id);
    setDirty(false);
    setMessage(savedTitle === title ? "Paper saved." : `Paper saved as “${savedTitle}” because that title already existed.`);
    router.replace(`/builder?paperId=${id}`);
    return { id, title: savedTitle };
  }

  async function downloadPdf(mode: "paper" | "key") {
    if (!printIds.length) {
      setMessage(selected.length ? "Select at least one question for the final paper." : "Assemble a paper before downloading a PDF.");
      return;
    }
    const saved = signedIn && savedId && !dirty ? { id: savedId, title } : null;
    setMessage(mode === "key" ? "Preparing answer key PDF…" : "Preparing paper PDF…");
    const omr = showOmr && previewQuestions.some((q) => q.questionType === "mcq") ? "1" : "0";
    const res = saved
      ? await fetch(`/api/papers/${saved.id}/export/pdf?mode=${mode}&set=${activeSet}&omr=${omr}`)
      : await fetch(`/api/builder/export/pdf?mode=${mode}&set=${activeSet}&omr=${omr}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            curriculumId,
            subjectId,
            medium,
            layoutMode,
            watermarkText: watermark,
            showAnswerKey,
            showOmrSheet: showOmr,
            questionIds: printIds,
            headerJson: {
              institute: instituteName,
              classLabel: (grade?.nameEn ?? "").replace(/^Class\s+/i, ""),
              subjectLabel: subject?.nameEn ?? "",
            },
            setCount,
            orPairing,
            answerSpace,
            twoUp,
            showQr,
            studioJson: { durationMinutes: paperDurationMinutes({ durationMinutes }) },
          }),
        });
    if (!res.ok) {
      const data = await res.json().catch(() => ({ error: "PDF export failed" }));
      setMessage(data.error ?? "PDF export failed");
      return;
    }
    applyQuotaFromDownload(res);
    await downloadResponseFile(res, mode === "key" ? "answer-key.pdf" : "paper.pdf");
    const downloaded = mode === "key" ? "Answer key PDF downloaded." : "Paper PDF downloaded.";
    setMessage(saved && saved.title !== title ? `${downloaded} Saved as “${saved.title}”.` : downloaded);
  }

  function builderExportBody() {
    return {
      title,
      curriculumId,
      subjectId,
      medium,
      layoutMode,
      watermarkText: watermark,
      showAnswerKey,
      showOmrSheet: showOmr,
      questionIds: printIds,
      headerJson: {
        institute: instituteName,
        classLabel: (grade?.nameEn ?? "").replace(/^Class\s+/i, ""),
        subjectLabel: subject?.nameEn ?? "",
      },
      setCount,
      orPairing,
      answerSpace,
      twoUp,
      showQr,
      studioJson: { durationMinutes: paperDurationMinutes({ durationMinutes }) },
    };
  }

  async function downloadDocx(mode: "paper" | "key") {
    if (!printIds.length) {
      setMessage(selected.length ? "Select at least one question for the final paper." : "Assemble a paper before downloading Word.");
      return;
    }
    const saved = signedIn && savedId && !dirty ? { id: savedId, title } : null;
    setMessage(mode === "key" ? "Preparing editable answer key…" : "Preparing editable Word paper…");
    const res = saved
      ? await fetch(`/api/papers/${saved.id}/export/docx?mode=${mode}&set=${activeSet}&medium=${medium}`)
      : await fetch(`/api/builder/export/docx?mode=${mode}&set=${activeSet}&medium=${medium}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(builderExportBody()),
        });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Word export failed"));
      return;
    }
    applyQuotaFromDownload(res);
    await downloadResponseFile(res, mode === "key" ? "answer-key.docx" : "paper.docx");
    setMessage(mode === "key" ? "Editable answer key downloaded." : "Editable Word paper downloaded.");
  }

  async function downloadBundle() {
    if (!printIds.length) {
      setMessage(selected.length ? "Select at least one question for the final paper." : "Assemble a paper before downloading the bundle.");
      return;
    }
    const saved = signedIn && savedId && !dirty ? { id: savedId } : null;
    setMessage("Preparing Sets A–D bundle…");
    const omr = showOmr && previewQuestions.some((q) => q.questionType === "mcq") ? "1" : "0";
    const res = saved
      ? await fetch(`/api/papers/${saved.id}/export/bundle?omr=${omr}`)
      : await fetch(`/api/builder/export/bundle?omr=${omr}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(builderExportBody()),
        });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Bundle export failed"));
      return;
    }
    applyQuotaFromDownload(res);
    await downloadResponseFile(res, "paper-bundle.zip");
    setMessage("Full bundle downloaded: Sets A–D papers, answer keys, and summary.");
  }

  async function publishMock() {
    if (!signedIn) {
      setMessage("Sign in to publish a mock.");
      router.push("/login?next=/builder");
      return;
    }
    if (!printIds.length) {
      setMessage("Select at least one question for the final paper.");
      return;
    }
    const saved = savedId && !dirty ? { id: savedId } : await savePaper();
    const id = saved?.id;
    if (!id) return;
    const res = await fetch("/api/mock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paperId: id, durationMinutes: paperDurationMinutes({ durationMinutes }) ?? 30 }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Publish failed");
      return;
    }
    const link = `${window.location.origin}${data.mockPath ?? `/mock/${data.mockExam.id}`}`;
    setMockLink(link);
    setMessage(`Mock published. Access code ${data.mockExam.accessCode}`);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Paper builder</p>
            <span className="th-aqua-pill px-2.5 py-0.5 text-xs">Dual medium</span>
            <span className="th-pop-pill px-2.5 py-0.5 text-xs">20–100 MCQs</span>
          </div>
          <h1 className="text-2xl font-bold text-[var(--th-text)]">3-step paper generation</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {dirty ? <span className="th-pop-pill px-3 py-1 text-xs">Unsaved changes</span> : null}
          {signedIn ? <Link href="/text-to-paper" className="btn-ghost px-4 py-2 text-sm">Text-to-Paper</Link> : null}
          {signedIn ? (
            <button type="button" onClick={() => savePaper()} disabled={noneChecked} className="btn-primary px-4 py-2 text-sm disabled:opacity-50">Save Paper</button>
          ) : (
            <Link href="/login?next=/builder" className="btn-ghost px-4 py-2 text-sm">Sign in to save</Link>
          )}
        </div>
      </div>
      {quotaNote ? <p className="text-sm text-[var(--th-text-2)]">{quotaNote}. Ready papers stay free without an account.</p> : null}

      <div className="grid gap-2 md:grid-cols-3">
        {STEPS.map(([id, label]) => (
          <button key={id} type="button" onClick={() => {
            if (id === 3 && selectedQuestions.length > 0 && printQuestions.length === 0) {
              setMessage("Select at least one question to open the studio.");
              return;
            }
            setStep(id);
          }} className={step === id ? "btn-primary px-3 py-3 text-left text-sm" : "btn-ghost px-3 py-3 text-left text-sm"}>
            {id}. {label}
          </button>
        ))}
      </div>
      {message ? <p className="glass-panel px-3 py-2 text-sm text-[var(--th-text)]">{message}</p> : null}

      {step === 1 ? (
        <div className="glass-panel space-y-4 p-4">
          <div className="flex gap-2">
            {(["PK", "GCC"] as const).map((r) => (
              <button key={r} type="button" onClick={() => { setRegion(r); setCurriculumId(""); setGradeId(""); setSubjectId(""); setChapterIds([]); }} className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold ${region === r ? "btn-primary" : "btn-ghost"}`}>
                {r === "PK" ? "Pakistan Boards" : "GCC Exams"}
              </button>
            ))}
          </div>
          <ClassShelf
            role={role}
            curriculumId={curriculumId}
            selectedId={gradeId}
            onSelect={(item) => {
              if (!item.selectable) return;
              setCurriculumId(item.curriculumId);
              setGradeId(item.id);
              setSubjectId("");
              setChapterIds([]);
            }}
          />
          <div className="grid gap-3 md:grid-cols-3">
            <label className="text-sm">Board / Curriculum
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={curriculumId} onChange={(e) => { setCurriculumId(e.target.value); setGradeId(""); setSubjectId(""); setChapterIds([]); }}>
                <option value="">Select</option>
                {curricula.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
              </select>
            </label>
            <label className="text-sm">Class
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={gradeId} onChange={(e) => { setGradeId(e.target.value); setSubjectId(""); setChapterIds([]); }}>
                <option value="">Select</option>
                {curriculum?.grades.map((g) => <option key={g.id} value={g.id}>{g.nameEn}</option>)}
              </select>
            </label>
            <label className="text-sm">Subject
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={subjectId} onChange={(e) => {
                const next = grade?.subjects.find((s) => s.id === e.target.value);
                setSubjectId(e.target.value);
                setChapterIds(next?.chapters.filter((ch) => ch.smartSyllabusStatus !== "excluded").map((ch) => ch.id) ?? []);
                if (next && grade) setTitle(`${curriculum?.nameEn ?? ""} ${grade.nameEn} ${next.nameEn}`.trim());
              }}>
                <option value="">Select</option>
                {grade?.subjects.map((s) => <option key={s.id} value={s.id}>{s.nameEn}</option>)}
              </select>
            </label>
          </div>

          {curriculumId && gradeId && subjectId ? (
            <button type="button" className="btn-emerald w-full py-3 text-sm" onClick={applyOfficialPreset}>
              Apply Official ALP / Smart Syllabus 2027 Preset
            </button>
          ) : null}
          {presetName ? <p className="text-sm text-[var(--th-accent-2)]">Active preset: {presetName}</p> : null}

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Chapters</p>
              <label className="flex items-center gap-2 text-xs text-[var(--th-text-2)]">
                Medium
                <select
                  className="rounded-xl px-2 py-1 text-sm text-[var(--th-text)]"
                  value={medium}
                  aria-label="Paper medium"
                  onChange={(e) => { setMedium(e.target.value as Medium); markDirty(); }}
                >
                  <option value="en">English</option>
                  <option value="ur">Urdu</option>
                  <option value="ar">Arabic</option>
                  <option value="dual_en_ur">Dual EN + UR</option>
                  <option value="dual_en_ar">Dual EN + AR</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-ghost px-3 py-1 text-xs"
                  disabled={!subject?.chapters.length}
                  onClick={() => {
                    setChapterIds(subject?.chapters.map((ch) => ch.id) ?? []);
                    markDirty();
                  }}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn-ghost px-3 py-1 text-xs"
                  disabled={!chapterIds.length}
                  onClick={() => {
                    setChapterIds([]);
                    markDirty();
                  }}
                >
                  Unselect All
                </button>
              </div>
            </div>
            <div className="grid max-h-72 gap-1 overflow-auto rounded-xl border p-2 md:grid-cols-2">
              {subject?.chapters.map((ch) => (
                <label key={ch.id} className="flex items-start gap-2 text-sm">
                  <input className="mt-1" type="checkbox" checked={chapterIds.includes(ch.id)} onChange={(e) => setChapterIds((prev) => e.target.checked ? [...prev, ch.id] : prev.filter((id) => id !== ch.id))} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      {ch.nameEn}
                      <span className={`rounded-full px-2 py-0.5 text-[10px] ${ch.smartSyllabusStatus === "excluded" ? "smart-badge-excluded" : ch.smartSyllabusStatus === "partial" ? "smart-badge-partial" : "smart-badge-included"}`}>
                        {ch.smartSyllabusStatus === "excluded" ? "Excluded" : ch.smartSyllabusStatus === "partial" ? "Partial" : "In 2027"}
                      </span>
                    </span>
                    <span className="mt-0.5 inline-flex rounded-full bg-[var(--th-surface-2)] px-2 py-0.5 text-[10px] text-[var(--th-text-2)]">
                      {formatChapterCountChip(chapterCounts(chapterAvailability, ch.id))}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--th-text-2)]">
              Selected chapters · {formatChapterCountChip(selectedAvailability)}
            </p>
            {role !== "student" && chapterIds.some((id) => (chapterAvailability[id]?.mcq ?? 0) < 8) ? (
              <p className="mt-2 text-sm">
                <Link href="/import" className="btn-ghost px-3 py-1 text-xs">Import questions for this chapter</Link>
              </p>
            ) : null}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {(["mcq", "short", "long"] as const).map((key) => {
              const max = key === "mcq" ? MCQ_MAX : Math.min(PAPER_MAX[key], poolCounts[key] || PAPER_MAX[key]);
              const min = key === "mcq" ? MCQ_MIN : 0;
              return (
                <label key={key} className="text-sm uppercase">{key} count
                  <input
                    type="number"
                    min={min}
                    max={max}
                    className="mt-1 w-full rounded-xl px-3 py-2"
                    value={counts[key]}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const next = Number.isFinite(raw) ? Math.floor(raw) : 0;
                      setCounts((prev) => ({ ...prev, [key]: key === "mcq" ? next : Math.min(max, Math.max(0, next)) }));
                    }}
                  />
                  <span className="mt-1 block text-[11px] normal-case text-[var(--th-text-2)]">
                    {key === "mcq"
                      ? `Available ${selectedAvailability.mcq} · MCQs must be between 20 and 100`
                      : `Available ${selectedAvailability[key]} · paper max ${PAPER_MAX[key]} · use 0–${max}`}
                  </span>
                  {key === "mcq" ? (
                    <span className="mt-1 block text-[11px] normal-case text-[var(--th-text-2)]">
                      Sets possible without repeating: {setsPossible}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
          {mcqOutOfRange ? <p className="th-pop-pill px-3 py-1 text-xs">MCQs must be between 20 and 100</p> : null}
          {mcqExceedsAvailable ? (
            <p className="th-pop-pill px-3 py-1 text-xs">
              Requested {counts.mcq} MCQs, but the selected chapters have only {selectedAvailability.mcq} available.
            </p>
          ) : null}
          <button
            type="button"
            className="btn-primary px-4 py-2 text-sm"
            disabled={mcqOutOfRange}
            onClick={() => {
              if (mcqOutOfRange) {
                setMessage("MCQs must be between 20 and 100");
                return;
              }
              setStep(2);
              assemble(false);
            }}
          >
            Continue to Smart Assemble
          </button>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-3">
          <div className="gap" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div className="seg" role="group" aria-label="Selection mode">
              <button type="button" aria-pressed={selectionMode === "auto"} onClick={() => setSelectionMode("auto")}>Automatic draft</button>
              <button
                type="button"
                aria-pressed={selectionMode === "manual"}
                onClick={() => {
                  setSelectionMode("manual");
                  setMessage("");
                  if (!manualItems.length) {
                    setSelected([]);
                    setIncluded([]);
                  }
                }}
              >
                Pick by hand
              </button>
            </div>
            {role !== "student" ? <Link className="btn small" href="/import">Import questions</Link> : null}
          </div>
          {selectionMode === "manual" ? (
            <div className="gap picksummary">
              <b>{manualItems.length} selected · Continue to paper</b>
              <button
                type="button"
                className="btn primary"
                disabled={manualItems.length < MCQ_MIN || manualItems.length > MCQ_MAX}
                onClick={() => {
                  if (manualItems.length < MCQ_MIN || manualItems.length > MCQ_MAX) {
                    setMessage("MCQs must be between 20 and 100");
                    return;
                  }
                  setCounts((prev) => ({ ...prev, mcq: manualItems.length }));
                  setMessage(manualContinueMessage(manualItems.length));
                  setStep(3);
                }}
              >
                Continue to paper
              </button>
            </div>
          ) : null}
          {selectionMode === "manual" ? (
            <ManualPickPanel
              questions={bank.filter((question) => question.questionType === "mcq")}
              chapters={(subject?.chapters ?? []).filter((chapter) => chapterIds.includes(chapter.id)).map((chapter) => ({ id: chapter.id, nameEn: chapter.nameEn }))}
              selected={manualItems}
              onChange={(items) => {
                setManualItems(items);
                const ids = items.map((item) => item.id);
                setSelected(ids);
                setIncluded(ids);
                setBank((prev) => {
                  const map = new Map(prev.map((question) => [question.id, question]));
                  for (const item of items) map.set(item.id, item);
                  return [...map.values()];
                });
                setMessage((prev) => (
                  /^Selected \d+ questions by hand\.$/.test(prev)
                    ? (items.length ? manualContinueMessage(items.length) : "")
                    : prev
                ));
                markDirty();
              }}
              sectionLabel={sectionLabel}
              onSectionLabel={(value) => { setSectionLabel(value); markDirty(); }}
              attemptN={attemptN}
              onAttemptN={(value) => { setAttemptN(value); markDirty(); }}
              canImport={role !== "student" && role !== null}
              onContinue={() => {
                if (manualItems.length < MCQ_MIN || manualItems.length > MCQ_MAX) {
                  setMessage("MCQs must be between 20 and 100");
                  return;
                }
                setCounts((prev) => ({ ...prev, mcq: manualItems.length }));
                setMessage(manualContinueMessage(manualItems.length));
                setStep(3);
              }}
            />
          ) : (
          <>
          <div className="glass-panel flex flex-wrap items-center gap-3 p-3 text-sm text-[var(--th-text)]">
            <span>Selected {printQuestions.length}/{selectedQuestions.length} · Total marks: {totalMarks}</span>
            <span>Easy {difficultyBalance.easy} · Medium {difficultyBalance.medium} · Hard {difficultyBalance.hard}</span>
            <span className="smart-badge-included rounded-full px-2 py-0.5 text-xs">Smart Syllabus 2027 · {smartCoverage}%</span>
            <span>{duplicateGuard ? "Duplicate Guard: clear" : "Duplicate Guard: duplicate found"}</span>
            <span>Filled {filled.mcq}/{counts.mcq} MCQ · {filled.short}/{counts.short} short · {filled.long}/{counts.long} long</span>
            <button type="button" className="btn-ghost px-3 py-1 text-xs" disabled={!selectedQuestions.length} onClick={() => { setIncluded(selected); markDirty(); }}>Select all</button>
            <button type="button" className="btn-ghost px-3 py-1 text-xs" disabled={!included.length} onClick={() => { setIncluded([]); markDirty(); }}>Clear</button>
          </div>
          {noneChecked ? <p className="text-sm text-[var(--th-warn)]">Select at least one question to open the studio, save, or export the paper.</p> : null}
          {syllabusFallback ? (
            <p className="glass-panel px-3 py-2 text-sm text-[var(--th-text)]" role="status">
              No questions are tagged for this syllabus in the selected chapters, so questions from the full syllabus were used.
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-primary px-4 py-2 text-sm" disabled={busy} onClick={() => assemble(true)}>{busy ? "Assembling…" : "Smart Auto-Assemble"}</button>
            <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => assemble(true)}>Reshuffle unpinned</button>
            <label className="flex items-center gap-2 text-sm text-[var(--th-text)]">
              Medium
              <select
                className="rounded-xl px-3 py-2"
                value={medium}
                aria-label="Paper medium"
                onChange={(e) => { setMedium(e.target.value as Medium); markDirty(); }}
              >
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="ar">Arabic</option>
                <option value="dual_en_ur">Dual EN + UR</option>
                <option value="dual_en_ar">Dual EN + AR</option>
              </select>
            </label>
            <button type="button" className="btn-emerald px-4 py-2 text-sm disabled:opacity-50" disabled={noneChecked || !printQuestions.length} onClick={() => {
              if (!printQuestions.length) {
                setMessage("Select at least one question to open the studio.");
                return;
              }
              setStep(3);
            }}>Open Multi-Output Studio</button>
          </div>
          <div className="space-y-2">
            {selectedQuestions.map((q, index) => {
              const checked = includedSet.has(q.id);
              const showEn = medium === "en" || medium === "dual_en_ur" || medium === "dual_en_ar";
              const showUr = medium === "ur" || medium === "dual_en_ur";
              const showAr = medium === "ar" || medium === "dual_en_ar";
              const urduStem = q.stemUr?.trim() || "";
              const arabicStem = q.stemAr?.trim() || "";
              const englishStem = englishCopy(q.stemEn, q.stemUr);
              const optionCount = Math.max(q.optionsEn?.length ?? 0, q.optionsUr?.length ?? 0, q.optionsAr?.length ?? 0);
              return (
              <div key={q.id} className={`glass-panel flex flex-col gap-2 p-3 md:flex-row md:items-start md:justify-between ${checked ? "" : "opacity-50"}`}>
                <div className="min-w-0 flex-1 text-sm text-[var(--th-text)]">
                  <label className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={checked}
                      aria-label={`Include question ${index + 1} in the final paper`}
                      onChange={(e) => toggleIncluded(q.id, e.target.checked)}
                    />
                    <span className="text-xs uppercase text-[var(--th-accent)]">{index + 1}. {q.questionType} · {q.difficulty} · {q.marks} mark · {q.chapterName}</span>
                  </label>
                  <div className="mt-1 pl-6">
                    {(showEn || (medium === "ur" && !urduStem) || (medium === "ar" && !arabicStem)) && englishStem ? <BidiMath text={englishStem} /> : null}
                    {showEn && !englishStem && urduStem && !showUr ? <p className="font-urdu mt-1 text-right" dir="rtl">{urduStem}</p> : null}
                    {showUr && urduStem ? <p className="font-urdu mt-1 text-[var(--th-text-2)]" dir="rtl">{urduStem}</p> : null}
                    {showAr && arabicStem ? <p className="mt-1 text-right text-[var(--th-text-2)]" dir="rtl">{arabicStem}</p> : null}
                    {q.questionType === "mcq" && optionCount ? (
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {Array.from({ length: optionCount }).map((_, optionIndex) => {
                          const englishOption = englishCopy(q.optionsEn?.[optionIndex], q.optionsUr?.[optionIndex]);
                          const urduOption = q.optionsUr?.[optionIndex]?.trim() || "";
                          const arabicOption = q.optionsAr?.[optionIndex]?.trim() || "";
                          const urduFallback = medium === "ur" && !urduOption;
                          const arabicFallback = medium === "ar" && !arabicOption;
                          return (
                          <div key={optionIndex} className="rounded-lg border border-[var(--th-border)] bg-[var(--th-surface)] px-2 py-1.5 text-xs text-[var(--th-text)]">
                            <span className="font-semibold text-[var(--th-accent)]">({String.fromCharCode(65 + optionIndex)})</span>
                            {(showEn || urduFallback || arabicFallback) && englishOption ? <span className="ml-1"><BidiMath text={englishOption} /></span> : null}
                            {showEn && !englishOption && urduOption && !showUr ? <p className="font-urdu mt-0.5 text-right" dir="rtl">{urduOption}</p> : null}
                            {showUr && urduOption ? <p className="font-urdu mt-0.5 text-right text-[var(--th-text-2)]" dir="rtl">{urduOption}</p> : null}
                            {showAr && arabicOption ? <p className="mt-0.5 text-right text-[var(--th-text-2)]" dir="rtl">{arabicOption}</p> : null}
                          </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex gap-2">
                  <ReportQuestionButton questionId={q.id} stem={q.stemEn} meta={q.chapterName} sourceScreen="builder" />
                  <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => swapQuestion(q)}>Swap</button>
                  <button type="button" className={pinned.includes(q.id) ? "btn-primary px-3 py-1 text-xs" : "btn-ghost px-3 py-1 text-xs"} onClick={() => setPinned((prev) => prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id])}>
                    {pinned.includes(q.id) ? "Pinned" : "Pin / Lock"}
                  </button>
                </div>
              </div>
              );
            })}
            {!selectedQuestions.length ? <p className="text-sm text-[var(--th-text-2)]">Assemble a paper to review, swap, and pin questions.</p> : null}
          </div>
          <label className="flex items-center gap-2 text-sm text-[var(--th-text)]">
            <input type="checkbox" checked={showAnswerKey} onChange={(e) => setShowAnswerKey(e.target.checked)} />
            Show teacher answer key from question_answers
          </label>
          </>
          )}
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-3">
          <div className="glass-panel flex flex-wrap gap-2 p-3">
            <button type="button" className={setCount === 4 ? "btn-primary px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm"} onClick={() => setSetCount(setCount === 4 ? 1 : 4)}>
              Set A–D Anti-Cheat Variants
            </button>
            <button type="button" className={answerKeyOnly ? "btn-primary px-3 py-2 text-sm" : "btn-ghost px-3 py-2 text-sm"} onClick={() => { setAnswerKeyOnly((v) => !v); setShowAnswerKey(true); }}>
              Separate Answer Key
            </button>
            <a
              href={buildEsheetHref({
                mcq: printQuestions.filter((q) => q.questionType === "mcq").length,
                short: printQuestions.filter((q) => q.questionType === "short").length,
                long: printQuestions.filter((q) => q.questionType === "long").length,
                subject: subject?.nameEn,
                klass: grade?.nameEn,
                title,
              })}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost px-3 py-2 text-sm"
            >
              Official PTB 2027 OSM E-Sheet
            </a>
            <label className={`flex items-center gap-2 rounded-full border border-[var(--th-border)] px-3 py-2 text-sm text-[var(--th-text)] ${previewQuestions.some((q) => q.questionType === "mcq") ? "" : "opacity-50"}`}>
              <input
                type="checkbox"
                checked={showOmr && previewQuestions.some((q) => q.questionType === "mcq")}
                disabled={!previewQuestions.some((q) => q.questionType === "mcq")}
                onChange={(e) => { setShowOmr(e.target.checked); markDirty(); }}
              />
              Include OMR Sheet
            </label>
            <button type="button" className="btn-primary px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={() => downloadPdf("paper")}>Download PDF</button>
            <button type="button" className="btn-ghost px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={() => downloadPdf("key")}>Download Answer Key PDF</button>
            <button type="button" className="btn-ghost px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={() => downloadDocx("paper")}>Editable Word (.docx)</button>
            <button type="button" className="btn-ghost px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={() => downloadDocx("key")}>Answer Key Word (.docx)</button>
            <button type="button" className="btn-emerald px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={() => downloadBundle()}>Download Full Bundle (Sets A–D + Keys + OMR)</button>
            <button type="button" className="btn-ghost px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={async () => {
              if (!printQuestions.length) {
                setMessage("Select at least one question for the final paper.");
                return;
              }
              if (signedIn) {
                const saved = savedId && !dirty ? { id: savedId } : await savePaper();
                if (saved?.id) window.open(`/papers/${saved.id}/print`, "_blank");
                return;
              }
              const res = await fetch("/api/builder/preview?mode=paper", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(builderExportBody()),
              });
              const data = await res.json().catch(() => ({ error: "Print preview failed" }));
              if (!res.ok) {
                setMessage(data.error ?? "Print preview failed");
                return;
              }
              window.open(`${data.printPath}?mode=paper&set=${activeSet}&omr=${showOmr ? "1" : "0"}`, "_blank");
            }}>Print A4</button>
            <button type="button" className="btn-emerald px-3 py-2 text-sm disabled:opacity-50" disabled={!printQuestions.length} onClick={publishMock}>Publish as Timed CBT Mock Exam</button>
          </div>
          {mockLink ? (
            <div className="glass-panel flex flex-wrap items-center gap-2 p-3 text-sm text-[var(--th-text)]">
              <a href={mockLink} className="text-[var(--th-accent-2)] underline">{mockLink}</a>
              <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => navigator.clipboard.writeText(mockLink)}>Copy mock link</button>
            </div>
          ) : null}
          <div className="grid gap-3 md:grid-cols-4">
            <label className="text-sm text-[var(--th-text)] md:col-span-2">Paper title
              <input className="mt-1 w-full rounded-xl px-3 py-2" value={title} onChange={(e) => { setTitle(e.target.value); markDirty(); }} />
            </label>
            <label className="text-sm text-[var(--th-text)]">Medium
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={medium} onChange={(e) => { setMedium(e.target.value as Medium); markDirty(); }}>
                <option value="en">English</option>
                <option value="ur">Urdu</option>
                <option value="ar">Arabic</option>
                <option value="dual_en_ur">Dual EN + UR</option>
                <option value="dual_en_ar">Dual EN + AR</option>
              </select>
            </label>
            <label className="text-sm text-[var(--th-text)]">Layout
              <select className="mt-1 w-full rounded-xl px-3 py-2" value={layoutMode} onChange={(e) => setLayoutMode(e.target.value as "1-P" | "2-P")}>
                <option value="1-P">1-P</option>
                <option value="2-P">2-P</option>
              </select>
            </label>
            <label className="text-sm text-[var(--th-text)]">Time (minutes)
              <input className="mt-1 w-full rounded-xl px-3 py-2" inputMode="numeric" placeholder="—" value={durationMinutes} onChange={(e) => { setDurationMinutes(e.target.value.replace(/[^\d]/g, "")); markDirty(); }} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {SET_LABELS.slice(0, setCount).map((label) => (
              <button key={label} type="button" onClick={() => setActiveSet(label)} className={activeSet === label ? "btn-primary px-3 py-1 text-sm" : "btn-ghost px-3 py-1 text-sm"}>Set {label}</button>
            ))}
          </div>
          <div className="glass-panel overflow-hidden p-3 sm:p-6">
            <ScaledPreview>
              <PaperPreview
                instituteName={instituteName}
                instituteAddress={instituteAddress}
                logoData={logoData}
                classLabel={(grade?.nameEn ?? "").replace(/^Class\s+/i, "")}
                subjectLabel={subject?.nameEn}
                title={title}
                subtitle={`${curriculum?.nameEn ?? ""} ${subject?.nameEn ?? ""}`}
                medium={medium}
                layoutMode={layoutMode}
                watermarkText={watermark}
                showAnswerKey={showAnswerKey}
                showOmrSheet={showOmr && !answerKeyOnly}
                totalMarks={totalMarks}
                questions={previewQuestions}
                setLabel={setCount > 1 ? activeSet : undefined}
                qrValue={showQr ? `${typeof window !== "undefined" ? window.location.origin : ""}/practice` : undefined}
                orPairing={orPairing}
                answerSpace={answerSpace}
                twoUp={twoUp}
                showAnswerKeySheet={showAnswerKey || answerKeyOnly}
                answerKeyOnly={answerKeyOnly}
                durationLabel={formatPaperDuration(durationMinutes)}
                freeWatermark={freeWatermark}
              />
            </ScaledPreview>
          </div>
        </div>
      ) : null}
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
