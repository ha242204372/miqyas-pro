import { and, count, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { mockAttempts, mockExams, papers, questions } from "@/db/schema";
import { json, withUser } from "@/lib/http";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { user } = auth;

  const [questionCount] = await db.select({ value: count() }).from(questions);
  const [paperCount] = await db
    .select({ value: count() })
    .from(papers)
    .where(eq(papers.instituteId, user.instituteId));
  const [mockCount] = await db
    .select({ value: count() })
    .from(mockExams)
    .where(and(eq(mockExams.instituteId, user.instituteId), eq(mockExams.isActive, true)));
  const [attemptCount] = await db
    .select({ value: count() })
    .from(mockAttempts)
    .innerJoin(mockExams, eq(mockAttempts.mockExamId, mockExams.id))
    .where(and(eq(mockExams.instituteId, user.instituteId), isNotNull(mockAttempts.submittedAt)));

  const expires = new Date(user.subscriptionExpiresAt);
  const ms = expires.getTime() - Date.now();
  const daysRemaining = Math.max(0, Math.ceil(ms / (1000 * 60 * 60 * 24)));
  const quotaUsed = paperCount.value;
  const quotaMax = user.maxPapersQuota;

  return json({
    institute: {
      name: user.instituteName,
      city: user.instituteCity,
      country: user.instituteCountry,
      plan: user.subscriptionPlan,
      expiresAt: expires.toISOString(),
    },
    metrics: {
      questions: questionCount.value,
      papers: paperCount.value,
      mockExams: mockCount.value,
      completedAttempts: attemptCount.value,
      quotaUsed,
      quotaMax,
      quotaPercent: quotaMax === 0 ? 0 : Math.min(100, Math.round((quotaUsed / quotaMax) * 100)),
      daysRemaining,
    },
  });
}
