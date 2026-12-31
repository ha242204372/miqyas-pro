import { error, json, readJson, withUser } from "@/lib/http";
import { publicIngestError } from "@/lib/ingest/errors";
import { parseIngestText } from "@/lib/ingest/text";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    text?: string;
    fileName?: string;
    profile?: string;
    subjectSlug?: string;
    subjectId?: string;
    chapterId?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const text = String(parsed.data.text ?? "").trim();
  if (!text) return error("Type or paste the questions from this image.");

  const subjectId = String(parsed.data.subjectId ?? "").trim();
  const chapterId = String(parsed.data.chapterId ?? "").trim();
  let existing: { id: string; chapterId: string; stemEn: string; stemUr: string | null }[] = [];
  if (subjectId) {
    try {
      existing = await findSubjectDuplicates(subjectId);
    } catch {
      existing = [];
    }
  }

  try {
    return json(
      parseIngestText({
        text,
        fileName: parsed.data.fileName,
        profile: parsed.data.profile,
        subjectSlug: parsed.data.subjectSlug,
        existing,
        chapterId,
      }),
    );
  } catch (err) {
    return error(publicIngestError(err, "The pasted questions could not be read."));
  }
}
