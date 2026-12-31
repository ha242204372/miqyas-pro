import { randomBytes } from "crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { institutes, mockExamQuestions, mockExams } from "@/db/schema";
import { error, json, readJson } from "@/lib/http";
import { mockSharePath } from "@/lib/mock-entry";
import { loadReadyPaper } from "@/lib/ready-papers";
import type { Medium } from "@/lib/types";

export const runtime = "nodejs";

const MEDIA = new Set(["en", "ur", "ar", "dual_en_ur", "dual_en_ar"]);

export async function POST(request: Request) {
  const parsed = await readJson<{
    board?: string;
    classSlug?: string;
    subjectSlug?: string;
    paperSlug?: string;
    medium?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const medium = (MEDIA.has(String(body.medium ?? "dual_en_ur")) ? body.medium : "dual_en_ur") as Medium;
  const loaded = await loadReadyPaper(
    String(body.board ?? ""),
    String(body.classSlug ?? ""),
    String(body.subjectSlug ?? ""),
    String(body.paperSlug ?? ""),
    medium,
  );
  if (!loaded) return error("Ready paper not found", 404);
  const mcqs = (loaded.paper.questions ?? []).filter((question) => question.questionType === "mcq");
  if (!mcqs.length) return error("Online mocks require at least one MCQ");

  const institute = (await db.select().from(institutes).limit(1))[0];
  if (!institute) return error("Institute is not configured", 500);

  const title = `${loaded.summary.title} · ${loaded.subject.gradeName} ${loaded.subject.subjectName}`;
  const existing = (
    await db
      .select()
      .from(mockExams)
      .where(and(eq(mockExams.instituteId, institute.id), eq(mockExams.title, title), eq(mockExams.isActive, true)))
      .limit(1)
  )[0];
  if (existing) {
    return json({
      mockExam: { id: existing.id, title: existing.title, accessCode: existing.accessCode, durationMinutes: existing.durationMinutes },
      mockPath: `/mock/${existing.id}`,
      sharePath: mockSharePath(existing.id, existing.accessCode),
    });
  }

  const language = medium === "ar" || medium === "dual_en_ar" ? "ar" : medium === "ur" || medium === "dual_en_ur" ? "ur" : "en";
  const accessCode = `MQ-${randomBytes(3).toString("hex").toUpperCase()}`;
  const inserted = await db
    .insert(mockExams)
    .values({
      paperId: null,
      instituteId: institute.id,
      title,
      curriculumId: loaded.paper.curriculumId,
      language,
      durationMinutes: loaded.summary.durationMinutes,
      totalMarks: mcqs.reduce((sum, question) => sum + (question.marksOverride ?? question.marks), 0),
      shuffleQuestions: false,
      accessCode,
      isActive: true,
    })
    .returning();
  await db.insert(mockExamQuestions).values(
    mcqs.map((question, index) => ({
      mockExamId: inserted[0].id,
      questionId: question.id,
      sortOrder: index + 1,
      marks: question.marksOverride ?? question.marks,
    })),
  );
  return json(
    {
      mockExam: {
        id: inserted[0].id,
        title: inserted[0].title,
        accessCode: inserted[0].accessCode,
        durationMinutes: inserted[0].durationMinutes,
      },
      mockPath: `/mock/${inserted[0].id}`,
      sharePath: mockSharePath(inserted[0].id, inserted[0].accessCode),
    },
    201,
  );
}
