import { eq } from "drizzle-orm";
import { db } from "@/db";
import { chapters, curricula, grades, subjects } from "@/db/schema";
import { error, json, withUser } from "@/lib/http";
import { findSubjectDuplicates, matchDuplicate } from "@/lib/pdf-mcq-duplicates";
import { extractPdfMcqText } from "@/lib/pdf-mcq-extract";
import { parseMcqText, validatePdfUpload } from "@/lib/pdf-mcq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;

  const form = await request.formData().catch(() => null);
  if (!form) return error("Upload a PDF with curriculum, class, subject, and chapter.");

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

  const node = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        gradeId: grades.id,
        curriculumId: curricula.id,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .innerJoin(curricula, eq(grades.curriculumId, curricula.id))
      .where(eq(chapters.id, chapterId))
      .limit(1)
  )[0];
  if (!node || node.subjectId !== subjectId || node.gradeId !== gradeId || node.curriculumId !== curriculumId) {
    return error("The selected chapter does not belong to that curriculum, class, and subject.");
  }

  let extracted;
  try {
    extracted = await extractPdfMcqText(Buffer.from(bytes));
  } catch {
    return error("The PDF is corrupt or could not be opened.");
  }
  if (!extracted.text.trim()) return error("The PDF has no extractable text.");

  const rows = parseMcqText(extracted.text, smartSyllabus);
  const existing = await findSubjectDuplicates(subjectId);
  const withDuplicates = rows.map((row) => ({
    ...row,
    duplicateMatch: matchDuplicate(row, existing, chapterId),
    duplicateAction: "skip" as const,
  }));

  return json({
    engine: extracted.engine,
    pageCount: extracted.pageCount,
    rows: withDuplicates,
    saved: false,
  });
}
