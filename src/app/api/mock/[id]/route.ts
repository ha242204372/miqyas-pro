import { eq } from "drizzle-orm";
import { db } from "@/db";
import { countries, curricula, mockExamQuestions, mockExams, papers } from "@/db/schema";
import { marketRegionSql } from "@/lib/catalog-refs";
import { error, json, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const rows = await db
    .select({ exam: mockExams, curriculumName: curricula.nameEn, region: marketRegionSql, medium: papers.medium })
    .from(mockExams)
    .innerJoin(curricula, eq(mockExams.curriculumId, curricula.id))
    .innerJoin(countries, eq(curricula.countryId, countries.id))
    .leftJoin(papers, eq(mockExams.paperId, papers.id))
    .where(eq(mockExams.id, id))
    .limit(1);
  if (!rows[0] || !rows[0].exam.isActive) return error("Mock exam not found", 404);

  const qs = await db.select().from(mockExamQuestions).where(eq(mockExamQuestions.mockExamId, id));

  return json({
    exam: {
      id: rows[0].exam.id,
      title: rows[0].exam.title,
      language: rows[0].exam.language,
      medium: rows[0].medium ?? null,
      durationMinutes: rows[0].exam.durationMinutes,
      totalMarks: rows[0].exam.totalMarks,
      questionCount: qs.length,
      curriculumName: rows[0].curriculumName,
      region: rows[0].region,
    },
  });
}
