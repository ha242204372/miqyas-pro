import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { curricula, mockExamQuestions, mockExams } from "@/db/schema";
import { json } from "@/lib/http";

export async function GET() {
  const rows = await db
    .select({
      exam: mockExams,
      curriculumName: curricula.nameEn,
      region: curricula.region,
    })
    .from(mockExams)
    .innerJoin(curricula, eq(mockExams.curriculumId, curricula.id))
    .where(eq(mockExams.isActive, true))
    .orderBy(desc(mockExams.createdAt));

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
      accessCode: row.exam.accessCode,
      questionCount: qs.length,
      curriculumName: row.curriculumName,
      region: row.region,
    });
  }
  return json({ exams });
}
