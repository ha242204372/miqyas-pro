import { and, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { branchMemberships, questions } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";

export type QuestionViewer = {
  id: string;
  role: SessionUser["role"];
  instituteId: string;
  branchIds: string[];
} | null;

export function adminImportVisibility() {
  return process.env.ADMIN_IMPORT_VISIBILITY?.trim() === "all" ? "all" : "own_institute_only";
}

export async function loadQuestionViewer(user: SessionUser | null | undefined): Promise<QuestionViewer> {
  if (!user) return null;
  const rows = await db
    .select({ branchId: branchMemberships.branchId })
    .from(branchMemberships)
    .where(eq(branchMemberships.userId, user.id));
  return {
    id: user.id,
    role: user.role,
    instituteId: user.instituteId,
    branchIds: rows.map((row) => row.branchId),
  };
}

export function visibleQuestionsFilter(viewer: QuestionViewer): SQL {
  if (viewer?.role === "admin" && adminImportVisibility() === "all") {
    return sql`true`;
  }

  const globalRows = eq(questions.ownerScope, "global");
  if (!viewer || viewer.role === "student") return globalRows;

  const branchShare =
    viewer.branchIds.length > 0
      ? and(eq(questions.branchShareMode, "branch"), inArray(questions.sourceBranchId, viewer.branchIds))
      : sql`false`;

  const instituteRows = and(
    eq(questions.ownerScope, "private"),
    eq(questions.instituteId, viewer.instituteId),
    or(eq(questions.branchShareMode, "institute"), branchShare),
  );

  return or(globalRows, instituteRows)!;
}

export function institutePaperFilter(instituteId: string | null | undefined): SQL {
  if (!instituteId) return eq(questions.ownerScope, "global");
  return or(
    eq(questions.ownerScope, "global"),
    and(eq(questions.ownerScope, "private"), eq(questions.instituteId, instituteId)),
  )!;
}
