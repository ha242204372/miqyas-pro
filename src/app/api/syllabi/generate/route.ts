import { db } from "@/db";
import { syllabusProfiles } from "@/db/schema";
import { eq } from "drizzle-orm";
import { error, json, readJson, withUser } from "@/lib/http";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { queryQuestions } from "@/lib/questions";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    slug?: string;
    chapterIds?: string[];
    subjectId?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.slug) return error("slug is required");
  const profile = (
    await db.select().from(syllabusProfiles).where(eq(syllabusProfiles.slug, body.slug)).limit(1)
  )[0];
  if (!profile) return error("Syllabus profile not found", 404);

  const rules = (profile.rulesJson ?? {}) as {
    counts?: { mcq?: number; short?: number; long?: number };
  };
  const counts = rules.counts ?? { mcq: 6, short: 0, long: 0 };
  const viewer = await loadQuestionViewer(auth.user);
  let pool = await queryQuestions({
    curriculumId: profile.curriculumId,
    subjectId: body.subjectId,
    chapterIds: body.chapterIds,
    syllabusTag: profile.slug,
    limit: 300,
    viewer,
  });
  if (!pool.length) {
    pool = await queryQuestions({
      curriculumId: profile.curriculumId,
      subjectId: body.subjectId,
      chapterIds: body.chapterIds,
      limit: 300,
      viewer,
    });
  }

  const pick = (type: "mcq" | "short" | "long", n: number) =>
    pool.filter((q) => q.questionType === type).slice(0, Math.max(0, n));

  const selected = [
    ...pick("mcq", counts.mcq ?? 0),
    ...pick("short", counts.short ?? 0),
    ...pick("long", counts.long ?? 0),
  ];

  return json({
    profile,
    questionIds: selected.map((q) => q.id),
    questions: selected,
    counts,
  });
}
