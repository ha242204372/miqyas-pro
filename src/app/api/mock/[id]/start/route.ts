import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mockAttempts, mockExams } from "@/db/schema";
import { isValidEmail } from "@/lib/email";
import { error, json, readJson } from "@/lib/http";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const exam = (await db.select().from(mockExams).where(eq(mockExams.id, id)).limit(1))[0];
  if (!exam || !exam.isActive) return error("Mock exam not found", 404);
  const parsed = await readJson<{
    studentName?: string;
    studentEmail?: string;
    accessCode?: string;
  }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  if (!body.studentName?.trim() || !body.studentEmail?.trim()) return error("Name and email are required");
  if (!isValidEmail(body.studentEmail)) return error("Enter a valid email address");
  if ((body.accessCode ?? "").trim().toUpperCase() !== exam.accessCode.toUpperCase()) {
    return error("Invalid access code", 403);
  }
  const inserted = await db
    .insert(mockAttempts)
    .values({
      mockExamId: exam.id,
      studentName: body.studentName.trim(),
      studentEmail: body.studentEmail.trim().toLowerCase(),
      totalMarks: exam.totalMarks,
    })
    .returning();
  return json({ attempt: inserted[0] }, 201);
}
