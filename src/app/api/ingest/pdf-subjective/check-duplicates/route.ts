import { withImporter, error, json, readJson } from "@/lib/http";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    subjectId?: string;
    chapterId?: string;
    questionType?: string;
    rows?: { localId?: string; stemEn?: string; stemUr?: string }[];
  }>(request);
  if (parsed.response) return parsed.response;
  const subjectId = String(parsed.data.subjectId ?? "");
  const chapterId = String(parsed.data.chapterId ?? "");
  const questionType = parsed.data.questionType === "short" || parsed.data.questionType === "long" ? parsed.data.questionType : null;
  const rows = Array.isArray(parsed.data.rows) ? parsed.data.rows : [];
  if (!subjectId) return error("Choose a subject before checking duplicates.");
  if (!questionType) return error("Choose Short Questions or Long Questions before checking duplicates.");

  const existing = await findSubjectDuplicates(subjectId, questionType);
  return json({
    matches: rows.map((row) => ({
      localId: String(row.localId ?? ""),
      duplicateMatch: matchDuplicate(
        { stemEn: String(row.stemEn ?? ""), stemUr: String(row.stemUr ?? "") },
        existing,
        chapterId,
      ),
    })),
  });
}
