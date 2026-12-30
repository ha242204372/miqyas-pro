import { addDaysIso, clampInt, daysBetweenIso, isIsoDate } from "@/lib/academic-dates";
import { classSlugFor, readyHref } from "@/lib/ready-href";
import type { SyllabusChapterRef } from "@/lib/syllabus-planner";

export type RevisionPhaseId = 1 | 2 | 3;

export type RevisionDay = {
  id: string;
  day: number;
  date: string;
  phase: RevisionPhaseId;
  phaseTitle: string;
  focus: string;
  hours: number;
  chapters: SyllabusChapterRef[];
  readyPaperHref: string;
  practiceHref: string;
};

export type RevisionPlanInput = {
  chapters: SyllabusChapterRef[];
  examDate: string;
  today: string;
  daysUntilExam?: number | null;
  dailyHours: number;
  boardSlug: string;
  gradeSlug: string;
  subjectSlug: string;
};

export type RevisionPlan = {
  examDate: string;
  today: string;
  daysUntilExam: number;
  dailyHours: number;
  phaseDays: { phase1: number; phase2: number; phase3: number };
  days: RevisionDay[];
};

export const REVISION_PHASES: Record<RevisionPhaseId, string> = {
  1: "Phase 1: Concept & Chapter Review",
  2: "Phase 2: Chapter MCQs & Short Qs",
  3: "Phase 3: Half-Book & Full-Book Timed Mocks",
};

export const REVISION_DRAFT_KEY = "miqyas-revision-planner-progress";

function orderedChapters(chapters: SyllabusChapterRef[]) {
  return [...chapters].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.nameEn.localeCompare(b.nameEn));
}

export function resolveDaysUntilExam(examDate: string, today: string, override?: number | null) {
  if (typeof override === "number" && Number.isFinite(override) && override > 0) {
    return clampInt(override, 1, 180, 21);
  }
  if (!isIsoDate(examDate) || !isIsoDate(today)) return 21;
  return Math.max(1, daysBetweenIso(today, examDate));
}

function phaseLengths(days: number) {
  let phase1 = Math.max(1, Math.round(days * 0.5));
  let phase3 = Math.max(1, Math.round(days * 0.2));
  let phase2 = days - phase1 - phase3;
  if (phase2 < 1) {
    phase2 = 1;
    if (phase1 > 1) phase1 -= 1;
    else if (phase3 > 1) phase3 -= 1;
  }
  const total = phase1 + phase2 + phase3;
  if (total !== days) phase2 += days - total;
  return { phase1, phase2, phase3: Math.max(1, phase3) };
}

function chapterAt(chapters: SyllabusChapterRef[], index: number) {
  if (!chapters.length) return [];
  return [chapters[index % chapters.length]];
}

function reviewPair(chapters: SyllabusChapterRef[], index: number) {
  if (!chapters.length) return [];
  const current = chapters[index % chapters.length];
  const previous = chapters[(index + chapters.length - 1) % chapters.length];
  return previous.id === current.id ? [current] : [previous, current];
}

export function planRevision(input: RevisionPlanInput): RevisionPlan {
  const examDate = isIsoDate(input.examDate) ? input.examDate : "2027-03-15";
  const today = isIsoDate(input.today) ? input.today : examDate;
  const daysUntilExam = resolveDaysUntilExam(examDate, today, input.daysUntilExam);
  const dailyHours = clampInt(input.dailyHours, 1, 8, 3);
  const chapters = orderedChapters(input.chapters);
  const lengths = phaseLengths(daysUntilExam);
  const classSlug = classSlugFor(input.gradeSlug);
  const subjectHref = readyHref(input.boardSlug || "ptb", classSlug, input.subjectSlug || "biology");
  const startDate = addDaysIso(examDate, -daysUntilExam);

  const days: RevisionDay[] = [];
  for (let i = 0; i < daysUntilExam; i += 1) {
    const day = i + 1;
    let phase: RevisionPhaseId = 1;
    if (day > lengths.phase1 + lengths.phase2) phase = 3;
    else if (day > lengths.phase1) phase = 2;

    const phaseIndex = phase === 1 ? i : phase === 2 ? i - lengths.phase1 : i - lengths.phase1 - lengths.phase2;
    const focusChapters =
      phase === 1 ? chapterAt(chapters, phaseIndex) : phase === 2 ? reviewPair(chapters, phaseIndex) : [];
    const chapterIndex = focusChapters[0] ? chapters.findIndex((chapter) => chapter.id === focusChapters[0].id) : phaseIndex;
    const chapterNumber =
      (focusChapters[0]?.sortOrder && focusChapters[0].sortOrder > 0 ? focusChapters[0].sortOrder : chapterIndex + 1) ||
      phaseIndex + 1;
    const half = phase === 3 && phaseIndex < Math.ceil(lengths.phase3 / 2);
    const paperSlug = phase === 3 ? (half ? "first-half" : "full-book") : `chapter-${chapterNumber}`;
    const readyPaperHref = `${subjectHref}/${paperSlug}`;
    const practiceHref = `/practice?ready=${input.boardSlug || "ptb"}/${classSlug}/${input.subjectSlug || "biology"}/${paperSlug}`;

    let focus = REVISION_PHASES[phase];
    if (phase === 1 && focusChapters[0]) focus = `Concept review · ${focusChapters[0].nameEn}`;
    if (phase === 2 && focusChapters.length) {
      focus = `MCQs & short questions · ${focusChapters.map((chapter) => chapter.nameEn).join(" + ")}`;
    }
    if (phase === 3) focus = half ? "Half-Book timed mock" : "Full-Book timed mock";

    days.push({
      id: `day-${day}`,
      day,
      date: addDaysIso(startDate, i),
      phase,
      phaseTitle: REVISION_PHASES[phase],
      focus,
      hours: dailyHours,
      chapters: focusChapters,
      readyPaperHref,
      practiceHref,
    });
  }

  return {
    examDate,
    today,
    daysUntilExam,
    dailyHours,
    phaseDays: lengths,
    days,
  };
}
