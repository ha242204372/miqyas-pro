import { MCQ_MAX, mcqCountInRange } from "@/lib/builder-limits";
import { getSessionUser } from "@/lib/auth";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { error, json, readJson } from "@/lib/http";
import { countQuestions, queryQuestions } from "@/lib/questions";
import { stripQuestionAnswers } from "@/lib/strip-answers";
import type { QuestionDTO } from "@/lib/types";
const PAPER_MAX = { short: 24, long: 10 } as const;

function clampCount(value: unknown, max: number) {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(max, Math.max(0, Math.floor(numeric)));
}

function pickAcrossChapters(
  pool: QuestionDTO[],
  type: QuestionDTO["questionType"],
  count: number,
  pinned: QuestionDTO[],
  chapterIds: string[],
) {
  const chosen = pinned.filter((q) => q.questionType === type);
  const used = new Set(chosen.map((q) => q.id));
  const queues = new Map<string, QuestionDTO[]>();
  for (const chapterId of chapterIds) queues.set(chapterId, []);
  for (const question of pool) {
    if (question.questionType !== type || used.has(question.id)) continue;
    const queue = queues.get(question.chapterId) ?? [];
    queue.push(question);
    queues.set(question.chapterId, queue);
  }
  for (const queue of queues.values()) {
    queue.sort((a, b) => a.difficulty.localeCompare(b.difficulty) || a.stemEn.localeCompare(b.stemEn));
  }

  while (chosen.length < count) {
    let progressed = false;
    for (const chapterId of chapterIds) {
      if (chosen.length >= count) break;
      const next = queues.get(chapterId)?.shift();
      if (!next) continue;
      chosen.push(next);
      used.add(next.id);
      progressed = true;
    }
    if (!progressed) break;
  }
  return chosen.slice(0, Math.max(count, pinned.filter((q) => q.questionType === type).length));
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  const viewer = await loadQuestionViewer(user);
  const parsed = await readJson<{
    subjectId?: string;
    chapterIds?: string[];
    syllabusTag?: string;
    counts?: { mcq?: number; short?: number; long?: number };
    pinnedIds?: string[];
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.subjectId || !body.chapterIds?.length) return error("subjectId and chapterIds are required");

  const chapterIds = [...new Set(body.chapterIds)];
  let pool = await queryQuestions({
    subjectId: body.subjectId,
    chapterIds,
    syllabusTag: body.syllabusTag || null,
    limit: 5000,
    viewer,
  });
  if (!pool.length) {
    pool = await queryQuestions({
      subjectId: body.subjectId,
      chapterIds,
      limit: 5000,
      viewer,
    });
  }

  const available = await countQuestions({
    subjectId: body.subjectId,
    chapterIds,
    syllabusTag: body.syllabusTag || null,
    viewer,
  });
  const poolCounts = pool.length
    ? {
        mcq: pool.filter((q) => q.questionType === "mcq").length,
        short: pool.filter((q) => q.questionType === "short").length,
        long: pool.filter((q) => q.questionType === "long").length,
      }
    : { mcq: available.mcq, short: available.short, long: available.long };

  const requestedMcq = Math.floor(Number(body.counts?.mcq ?? 0));
  if (!mcqCountInRange(requestedMcq)) {
    return error("MCQs must be between 20 and 100");
  }
  const limits = {
    mcq: MCQ_MAX,
    short: Math.min(PAPER_MAX.short, poolCounts.short),
    long: Math.min(PAPER_MAX.long, poolCounts.long),
  };
  const requested = {
    mcq: requestedMcq,
    short: Math.max(0, Math.floor(Number(body.counts?.short ?? 0) || 0)),
    long: Math.max(0, Math.floor(Number(body.counts?.long ?? 0) || 0)),
  };
  const counts = {
    mcq: requested.mcq,
    short: clampCount(requested.short, limits.short),
    long: clampCount(requested.long, limits.long),
  };
  if (counts.mcq + counts.short + counts.long === 0) {
    return error("Choose at least one MCQ, short, or long question within the available limits.");
  }

  const pinned = pool.filter((q) => (body.pinnedIds ?? []).includes(q.id));
  const selected = [
    ...pickAcrossChapters(pool, "mcq", counts.mcq, pinned, chapterIds),
    ...pickAcrossChapters(pool, "short", counts.short, pinned, chapterIds),
    ...pickAcrossChapters(pool, "long", counts.long, pinned, chapterIds),
  ];
  const ids = new Set<string>();
  const unique = selected.filter((q) => {
    if (ids.has(q.id)) return false;
    ids.add(q.id);
    return true;
  });

  const clamped =
    requested.mcq !== counts.mcq || requested.short !== counts.short || requested.long !== counts.long;

  const visible = user ? unique : unique.map((question) => stripQuestionAnswers(question));
  return json({
    questions: visible,
    questionIds: unique.map((q) => q.id),
    requested,
    counts,
    limits,
    clamped,
    filled: {
      mcq: unique.filter((q) => q.questionType === "mcq").length,
      short: unique.filter((q) => q.questionType === "short").length,
      long: unique.filter((q) => q.questionType === "long").length,
    },
    poolSize: pool.length,
    chapterCounts: Object.fromEntries(
      chapterIds.map((chapterId) => [
        chapterId,
        unique.filter((q) => q.chapterId === chapterId).length,
      ]),
    ),
  });
}
