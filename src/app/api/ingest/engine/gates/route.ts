import { error, json, readJson, withUser } from "@/lib/http";
import { reevaluateQuestions, summarize } from "@/lib/ingest/parse";
import type { IngestQuestion } from "@/lib/ingest/types";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    questions?: IngestQuestion[];
    subjectId?: string;
    chapterId?: string;
    contentOnly?: boolean;
  }>(request);
  if (parsed.response) return parsed.response;
  const questions = Array.isArray(parsed.data.questions) ? parsed.data.questions : [];
  if (!questions.length) return error("Send at least one question row to re-check.");

  let existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[] = [];
  const subjectId = String(parsed.data.subjectId ?? "");
  const chapterId = String(parsed.data.chapterId ?? "");
  if (subjectId) {
    try {
      existing = await findSubjectDuplicates(subjectId);
    } catch {
      existing = [];
    }
  }

  const next = reevaluateQuestions(questions, existing, chapterId, { contentOnly: Boolean(parsed.data.contentOnly) });
  return json({ saved: false, summary: summarize(next), questions: next });
}
