import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { mockAttempts, mockExams } from "@/db/schema";
import { error, json, withUser, rejectBadUuid } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const exam = (await db.select().from(mockExams).where(eq(mockExams.id, id)).limit(1))[0];
  if (!exam) return error("Mock exam not found", 404);
  if (exam.instituteId !== auth.user.instituteId) return error("Mock exam not found", 404);
  const attempts = await db
    .select()
    .from(mockAttempts)
    .where(eq(mockAttempts.mockExamId, id))
    .orderBy(desc(mockAttempts.startedAt));
  return json({
    exam: { id: exam.id, title: exam.title, accessCode: exam.accessCode },
    attempts: attempts.map((attempt) => ({
      id: attempt.id,
      studentName: attempt.studentName,
      studentEmail: attempt.studentEmail,
      studentRoll: attempt.studentRoll,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      score: attempt.score,
      totalMarks: attempt.totalMarks,
      percentage: attempt.percentage,
      timeSpentSeconds: attempt.timeSpentSeconds,
    })),
  });
}
