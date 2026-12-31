import { error, json, withImporter } from "@/lib/http";
import { headerTextFromExtracted, resolveCatalogNode } from "@/lib/ingest-catalog";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import { extractPdfMcqText } from "@/lib/pdf-mcq-extract";
import { applyAnswerKey, parseAnswerKeyText, parseMcqLines, validatePdfUpload } from "@/lib/pdf-mcq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 21 * 1024 * 1024) return error("PDF exceeds the 20 MB size limit.");

  const form = await request.formData().catch(() => null);
  if (!form) {
    if (contentLength > 20 * 1024 * 1024) return error("PDF exceeds the 20 MB size limit.");
    return error("Upload a PDF with curriculum, class, subject, and chapter.");
  }

  const earlyFile = form.get("file");
  if (earlyFile instanceof File && earlyFile.size > 20 * 1024 * 1024) {
    return error("PDF exceeds the 20 MB size limit.");
  }

  const curriculumId = String(form.get("curriculumId") ?? "");
  const gradeId = String(form.get("gradeId") ?? "");
  const subjectId = String(form.get("subjectId") ?? "");
  const chapterId = String(form.get("chapterId") ?? "");
  const smartSyllabus = String(form.get("smartSyllabus") ?? "ptb-alp-2026").trim() || "ptb-alp-2026";
  const file = form.get("file");

  if (!curriculumId || !gradeId || !subjectId || !chapterId) {
    return error("Select Board/Curriculum, Class, Subject, and Chapter before parsing.");
  }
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
    extracted = await extractPdfMcqText(Buffer.from(bytes), smartSyllabus);
  } catch {
    return error("The PDF is corrupt or could not be opened.");
  }
  if (!extracted.text.trim()) return error("The PDF has no extractable text.");

  let rows = extracted.questions?.length ? extracted.questions : parseMcqLines(extracted.lines, smartSyllabus);
  const junk = rows.length === 0 || rows.every((row) => {
    const stem = `${row.stemEn} ${row.stemUr}`.trim();
    const emptyOptions = ![...row.optionsEn, ...row.optionsUr].some((item) => item.trim());
    return emptyOptions && (/adnan\s+sheeraz/i.test(stem) || /^9\s*\(/.test(stem) || stem.length < 8);
  });
  if (!extracted.questions?.length && junk) {
    return error("No MCQ rows could be read from this PDF. The header was not treated as a question.");
  }
  const keyFile = form.get("answerKey");
  if (keyFile instanceof File && keyFile.size > 0) {
    const keyBytes = new Uint8Array(await keyFile.arrayBuffer());
    const keyError = validatePdfUpload({ name: keyFile.name, type: keyFile.type, size: keyFile.size }, keyBytes);
    if (keyError) return error(`Answer key PDF: ${keyError}`);
    try {
      const keyExtracted = await extractPdfMcqText(Buffer.from(keyBytes), smartSyllabus, false);
      rows = applyAnswerKey(rows, parseAnswerKeyText(keyExtracted.text));
    } catch {
      return error("The answer key PDF is corrupt or could not be opened.");
    }
  }
  const existing = await findSubjectDuplicates(subjectId);
  const withDuplicates = rows.map((row) => ({
    ...row,
    duplicateMatch: matchDuplicate(row, existing, chapterId),
    duplicateAction: "skip" as const,
  }));

  return json({
    engine: extracted.engine,
    pageCount: extracted.pageCount,
    headerText: headerTextFromExtracted(extracted.text),
    rows: withDuplicates,
    saved: false,
  });
}
