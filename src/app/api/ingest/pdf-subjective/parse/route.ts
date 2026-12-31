import { error, json, withImporter } from "@/lib/http";
import { headerTextFromExtracted, resolveCatalogNode } from "@/lib/ingest-catalog";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import { extractPdfPlainText } from "@/lib/pdf-mcq-extract";
import { validatePdfUpload } from "@/lib/pdf-mcq";
import { parseSubjectiveLines, type SubjectiveQuestionType } from "@/lib/pdf-subjective";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 21 * 1024 * 1024) return error("PDF exceeds the 20 MB size limit.");

  const form = await request.formData().catch(() => null);
  if (!form) return error("Upload a PDF with curriculum, class, subject, chapter, and question type.");

  const earlyFile = form.get("file");
  if (earlyFile instanceof File && earlyFile.size > 20 * 1024 * 1024) {
    return error("PDF exceeds the 20 MB size limit.");
  }

  const curriculumId = String(form.get("curriculumId") ?? "");
  const gradeId = String(form.get("gradeId") ?? "");
  const subjectId = String(form.get("subjectId") ?? "");
  const chapterId = String(form.get("chapterId") ?? "");
  const smartSyllabus = String(form.get("smartSyllabus") ?? "ptb-alp-2026").trim() || "ptb-alp-2026";
  const questionTypeRaw = String(form.get("questionType") ?? "");
  const questionType: SubjectiveQuestionType | null =
    questionTypeRaw === "short" || questionTypeRaw === "long" ? questionTypeRaw : null;
  const file = form.get("file");

  if (!curriculumId || !gradeId || !subjectId || !chapterId) {
    return error("Select Board/Curriculum, Class, Subject, and Chapter before parsing.");
  }
  if (!questionType) return error("Choose Short Questions or Long Questions before parsing.");
  if (!(file instanceof File)) return error("Choose a PDF file to parse.");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const uploadError = validatePdfUpload({ name: file.name, type: file.type, size: file.size }, bytes);
  if (uploadError) return error(uploadError);

  const node = await resolveCatalogNode({ curriculumId, gradeId, subjectId, chapterId });
  if (!node) {
    return error("The selected chapter does not belong to that curriculum, class, and subject.");
  }

  let extracted;
  try {
    extracted = await extractPdfPlainText(Buffer.from(bytes));
  } catch {
    return error("The PDF is corrupt or could not be opened.");
  }
  if (!extracted.text.trim()) return error("The PDF has no extractable text.");

  const rows = parseSubjectiveLines(extracted.lines, questionType, smartSyllabus);
  if (!rows.length) return error("No numbered short or long questions were found in the PDF.");

  const existing = await findSubjectDuplicates(subjectId, questionType);
  const withDuplicates = rows.map((row) => ({
    ...row,
    duplicateMatch: matchDuplicate(row, existing, chapterId),
    duplicateAction: "skip" as const,
  }));

  return json({
    engine: extracted.engine,
    pageCount: extracted.pageCount,
    headerText: headerTextFromExtracted(extracted.text),
    questionType,
    rows: withDuplicates,
    saved: false,
  });
}
