import { error, json, readJson, withUser } from "@/lib/http";
import { queryQuestions } from "@/lib/questions";
import type { QuestionDTO } from "@/lib/types";

function pickBalanced(pool: QuestionDTO[], type: QuestionDTO["questionType"], count: number, pinned: QuestionDTO[]) {
  const chosen = pinned.filter((q) => q.questionType === type);
  const used = new Set(chosen.map((q) => q.id));
  const buckets: Record<string, QuestionDTO[]> = { easy: [], medium: [], hard: [] };
  for (const q of pool) {
    if (q.questionType !== type || used.has(q.id)) continue;
    (buckets[q.difficulty] ?? buckets.medium).push(q);
  }
  const order = ["easy", "medium", "hard"];
  let cursor = 0;
  while (chosen.length < count) {
    const bucket = buckets[order[cursor % order.length]];
    cursor += 1;
    const next = bucket.shift();
    if (next) {
      chosen.push(next);
      used.add(next.id);
      continue;
    }
    if (order.every((key) => buckets[key].length === 0)) break;
  }
  return chosen.slice(0, Math.max(count, pinned.filter((q) => q.questionType === type).length));
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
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

  let pool = await queryQuestions({
    subjectId: body.subjectId,
    chapterIds: body.chapterIds,
    syllabusTag: body.syllabusTag || null,
    limit: 400,
  });
  if (!pool.length) {
    pool = await queryQuestions({
      subjectId: body.subjectId,
      chapterIds: body.chapterIds,
      limit: 400,
    });
  }

  const pinned = pool.filter((q) => (body.pinnedIds ?? []).includes(q.id));
  const counts = {
    mcq: Math.max(0, Number(body.counts?.mcq ?? 0)),
    short: Math.max(0, Number(body.counts?.short ?? 0)),
    long: Math.max(0, Number(body.counts?.long ?? 0)),
  };
  const selected = [
    ...pickBalanced(pool, "mcq", counts.mcq, pinned),
    ...pickBalanced(pool, "short", counts.short, pinned),
    ...pickBalanced(pool, "long", counts.long, pinned),
  ];
  const ids = new Set<string>();
  const unique = selected.filter((q) => {
    if (ids.has(q.id)) return false;
    ids.add(q.id);
    return true;
  });

  return json({
    questions: unique,
    questionIds: unique.map((q) => q.id),
    requested: counts,
    filled: {
      mcq: unique.filter((q) => q.questionType === "mcq").length,
      short: unique.filter((q) => q.questionType === "short").length,
      long: unique.filter((q) => q.questionType === "long").length,
    },
    poolSize: pool.length,
  });
}
