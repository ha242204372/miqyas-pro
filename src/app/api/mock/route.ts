import { randomBytes } from "crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { countries, curricula, mockExamQuestions, mockExams, papers } from "@/db/schema";
import { marketRegionSql } from "@/lib/catalog-refs";
import { error, json, readJson, withUser } from "@/lib/http";
import { getPaperById } from "@/lib/papers";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const rows = await db
    .select({
      exam: mockExams,
      curriculumName: curricula.nameEn,
      region: marketRegionSql,
    })
    .from(mockExams)
    .innerJoin(curricula, eq(mockExams.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .where(and(eq(mockExams.isActive, true), eq(mockExams.instituteId, auth.user.instituteId)))
    .orderBy(desc(mockExams.createdAt));
  const staff = auth.user.role !== "student";

  const exams = [];
  for (const row of rows) {
    const qs = await db
      .select()
      .from(mockExamQuestions)
      .where(eq(mockExamQuestions.mockExamId, row.exam.id));
    exams.push({
      id: row.exam.id,
      title: row.exam.title,
      language: row.exam.language,
      durationMinutes: row.exam.durationMinutes,
      totalMarks: row.exam.totalMarks,
      ...(staff ? { accessCode: row.exam.accessCode } : {}),
      questionCount: qs.length,
      curriculumName: row.curriculumName,
      region: row.region,
    });
  }
  return json({ exams });
}

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const parsed = await readJson<{
    paperId?: string;
    durationMinutes?: number;
    language?: "en" | "ar" | "ur";
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.paperId) return error("paperId is required");
  const paper = await getPaperById(body.paperId, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  const mcqs = (paper.questions ?? []).filter((q) => q.questionType === "mcq");
  if (!mcqs.length) return error("Online mocks require at least one MCQ");

  const language =
    body.language ??
    (paper.medium === "ar" || paper.medium === "dual_en_ar"
      ? "ar"
      : paper.medium === "ur" || paper.medium === "dual_en_ur"
        ? "ur"
        : "en");
  const accessCode = `MQ-${randomBytes(3).toString("hex").toUpperCase()}`;
  const inserted = await db
    .insert(mockExams)
    .values({
      paperId: paper.id,
      instituteId: auth.user.instituteId,
      title: paper.title,
      curriculumId: paper.curriculumId,
      language,
      durationMinutes: body.durationMinutes ?? 30,
      totalMarks: mcqs.reduce((s, q) => s + (q.marksOverride ?? q.marks), 0),
      shuffleQuestions: false,
      accessCode,
      isActive: true,
    })
    .returning();
  await db.insert(mockExamQuestions).values(
    mcqs.map((q, i) => ({
      mockExamId: inserted[0].id,
      questionId: q.id,
      sortOrder: i + 1,
      marks: q.marksOverride ?? q.marks,
    })),
  );
  await db.update(papers).set({ status: "published", updatedAt: new Date() }).where(eq(papers.id, paper.id));
  return json({ mockExam: inserted[0], mockPath: `/mock/${inserted[0].id}` }, 201);
}
