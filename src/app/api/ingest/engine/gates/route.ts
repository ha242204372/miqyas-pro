import { error, json, readJson, withImporter } from "@/lib/http";
import { loadIngestSourceContext } from "@/lib/ingest-catalog";
import { reevaluateQuestions, summarize } from "@/lib/ingest/parse";
import type { IngestQuestion } from "@/lib/ingest/types";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";
import type { BankDuplicateRow } from "@/lib/ingest-source-tag";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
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

  let existing: BankDuplicateRow[] = [];
  const subjectId = String(parsed.data.subjectId ?? "");
  const chapterId = String(parsed.data.chapterId ?? "");
  if (subjectId) {
    try {
      existing = await findSubjectDuplicates(subjectId);
    } catch {
      existing = [];
    }
  }
  const source = chapterId ? await loadIngestSourceContext(chapterId) : null;

  const next = reevaluateQuestions(questions, existing, chapterId, {
    contentOnly: Boolean(parsed.data.contentOnly),
    source,
  });
  return json({ saved: false, summary: summarize(next), questions: next });
}
