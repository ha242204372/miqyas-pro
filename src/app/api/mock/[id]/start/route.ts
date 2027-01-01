import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mockAttempts, mockExams } from "@/db/schema";
import { error, json, readJson, rejectBadUuid } from "@/lib/http";
import { validateMockEntry } from "@/lib/mock-entry";
import { loadMockQuestions } from "@/lib/mock-questions";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const exam = (await db.select().from(mockExams).where(eq(mockExams.id, id)).limit(1))[0];
  if (!exam || !exam.isActive) return error("Mock exam not found", 404);
  const parsed = await readJson<{
    studentName?: string;
    studentEmail?: string;
    studentRoll?: string;
    accessCode?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const entry = validateMockEntry({ ...parsed.data, expectedCode: exam.accessCode });
  if (!entry.ok) return error(entry.error, entry.error === "Invalid access code" ? 403 : 400);
  const inserted = await db
    .insert(mockAttempts)
    .values({
      mockExamId: exam.id,
      studentName: entry.studentName,
      studentEmail: entry.studentEmail,
      studentRoll: entry.studentRoll,
      totalMarks: exam.totalMarks,
    })
    .returning();
  const questions = await loadMockQuestions(exam.id, exam.shuffleQuestions, exam.instituteId);
  return json({ attempt: inserted[0], questions }, 201);
}
