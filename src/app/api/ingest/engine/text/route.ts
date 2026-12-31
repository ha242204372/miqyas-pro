import { error, json, readJson, withImporter } from "@/lib/http";
import { publicIngestError } from "@/lib/ingest/errors";
import { loadIngestSourceContext } from "@/lib/ingest-catalog";
import { parseIngestText } from "@/lib/ingest/text";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";
import type { BankDuplicateRow } from "@/lib/ingest-source-tag";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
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
  let existing: BankDuplicateRow[] = [];
  if (subjectId) {
    try {
      existing = await findSubjectDuplicates(subjectId);
    } catch {
      existing = [];
    }
  }
  const source = chapterId ? await loadIngestSourceContext(chapterId, parsed.data.profile) : null;

  try {
    return json(
      parseIngestText({
        text,
        fileName: parsed.data.fileName,
        profile: parsed.data.profile,
        subjectSlug: parsed.data.subjectSlug,
        existing,
        chapterId,
        source,
      }),
    );
  } catch (err) {
    return error(publicIngestError(err, "The pasted questions could not be read."));
  }
}
