import { addDaysIso, clampInt, isIsoDate } from "@/lib/academic-dates";

export type SyllabusWeekKind =
  | "teaching"
  | "chapter-test"
  | "quarter-test"
  | "half-book"
  | "full-book"
  | "buffer";

export type SyllabusWeekStatus = "Planned" | "In Progress" | "Completed";

export type SyllabusChapterRef = {
  id: string;
  nameEn: string;
  nameUr?: string | null;
  sortOrder?: number;
};

export type SyllabusWeek = {
  week: number;
  startDate: string;
  kind: SyllabusWeekKind;
  title: string;
  chapters: SyllabusChapterRef[];
  lectures: number;
  status: SyllabusWeekStatus;
};

export type SyllabusPlanInput = {
  chapters: SyllabusChapterRef[];
  startDate: string;
  totalWeeks: number;
  weeklyLectures: number;
};

export type SyllabusPlan = {
  startDate: string;
  totalWeeks: number;
  weeklyLectures: number;
  teachingWeeks: number;
  testWeeks: number;
  weeks: SyllabusWeek[];
};

const KIND_TITLE: Record<SyllabusWeekKind, string> = {
  teaching: "Teaching",
  "chapter-test": "Chapter Test",
  "quarter-test": "Quarter Test",
  "half-book": "Half-Book",
  "full-book": "Full-Book",
  buffer: "Buffer / Revision",
};

function orderedChapters(chapters: SyllabusChapterRef[]) {
  return [...chapters].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.nameEn.localeCompare(b.nameEn));
}

function placeMilestone(kinds: SyllabusWeekKind[], index: number, kind: SyllabusWeekKind) {
  const last = kinds.length - 1;
  const slot = Math.min(last, Math.max(0, index));
  if (kinds[slot] === "teaching") {
    kinds[slot] = kind;
    return;
  }
  for (let offset = 1; offset < kinds.length; offset += 1) {
    const right = slot + offset;
    const left = slot - offset;
    if (right <= last && kinds[right] === "teaching") {
      kinds[right] = kind;
      return;
    }
    if (left >= 0 && kinds[left] === "teaching") {
      kinds[left] = kind;
      return;
    }
  }
}

export function milestoneKinds(totalWeeks: number, chapterCount: number): SyllabusWeekKind[] {
  const weeks = clampInt(totalWeeks, 12, 36, 12);
  const kinds: SyllabusWeekKind[] = Array.from({ length: weeks }, () => "teaching");
  const last = weeks - 1;

  placeMilestone(kinds, last, "full-book");
  placeMilestone(kinds, Math.round(weeks * 0.5) - 1, "half-book");
  placeMilestone(kinds, Math.round(weeks * 0.25) - 1, "quarter-test");

  const chapterTests = Math.min(4, Math.max(1, Math.ceil(Math.max(chapterCount, 1) / 4)));
  for (let i = 1; i <= chapterTests; i += 1) {
    const index = Math.round((i * weeks) / (chapterTests + 2)) - 1;
    if (index > 0 && index < last) placeMilestone(kinds, index, "chapter-test");
  }

  if (weeks >= 16) {
    placeMilestone(kinds, last - 1, "buffer");
  }

  return kinds;
}

function chapterLabel(chapters: SyllabusChapterRef[]) {
  if (!chapters.length) return "Review";
  if (chapters.length === 1) return chapters[0].nameEn;
  return `${chapters[0].nameEn} – ${chapters[chapters.length - 1].nameEn}`;
}

export function planSyllabus(input: SyllabusPlanInput): SyllabusPlan {
  const totalWeeks = clampInt(input.totalWeeks, 12, 36, 12);
  const weeklyLectures = clampInt(input.weeklyLectures, 1, 12, 5);
  const startDate = isIsoDate(input.startDate) ? input.startDate : "2026-09-01";
  const chapters = orderedChapters(input.chapters);
  const kinds = milestoneKinds(totalWeeks, chapters.length);
  const teachingIndexes = kinds
    .map((kind, index) => (kind === "teaching" ? index : -1))
    .filter((index) => index >= 0);

  const buckets: SyllabusChapterRef[][] = teachingIndexes.map(() => []);
  if (teachingIndexes.length && chapters.length) {
    chapters.forEach((chapter, index) => {
      const slot = Math.min(
        teachingIndexes.length - 1,
        Math.floor((index * teachingIndexes.length) / chapters.length),
      );
      buckets[slot].push(chapter);
    });
  }

  const weeks: SyllabusWeek[] = kinds.map((kind, index) => {
    const teachingSlot = teachingIndexes.indexOf(index);
    const assigned = teachingSlot >= 0 ? buckets[teachingSlot] : [];
    const resolvedKind: SyllabusWeekKind = kind === "teaching" && !assigned.length ? "buffer" : kind;
    return {
      week: index + 1,
      startDate: addDaysIso(startDate, index * 7),
      kind: resolvedKind,
      title:
        resolvedKind === "teaching"
          ? chapterLabel(assigned)
          : resolvedKind === "buffer" && kind === "teaching"
            ? "Review / catch-up"
            : KIND_TITLE[resolvedKind],
      chapters: assigned,
      lectures: resolvedKind === "teaching" ? weeklyLectures : Math.max(1, Math.min(weeklyLectures, 2)),
      status: "Planned",
    };
  });

  return {
    startDate,
    totalWeeks,
    weeklyLectures,
    teachingWeeks: weeks.filter((week) => week.kind === "teaching").length,
    testWeeks: weeks.filter((week) => week.kind !== "teaching" && week.kind !== "buffer").length,
    weeks,
  };
}

export function applyWeekEdits(
  plan: SyllabusPlan,
  edits: Record<number, { status?: SyllabusWeekStatus; title?: string }>,
): SyllabusPlan {
  return {
    ...plan,
    weeks: plan.weeks.map((week) => {
      const edit = edits[week.week];
      if (!edit) return week;
      return {
        ...week,
        status: edit.status ?? week.status,
        title: edit.title?.trim() ? edit.title.trim() : week.title,
      };
    }),
  };
}

export const SYLLABUS_DRAFT_KEY = "miqyas-syllabus-planner-draft";
