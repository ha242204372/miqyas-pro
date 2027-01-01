import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { aiQuestionDrafts, knowledgeSources } from "@/db/schema";
import { draftIdentity } from "./draft-identity";

export async function collapseDuplicatePendingDrafts(instituteId: string) {
  const rows = await db
    .select({
      id: aiQuestionDrafts.id,
      stemEn: aiQuestionDrafts.stemEn,
      createdAt: aiQuestionDrafts.createdAt,
    })
    .from(aiQuestionDrafts)
    .innerJoin(knowledgeSources, eq(aiQuestionDrafts.sourceId, knowledgeSources.id))
    .where(and(eq(knowledgeSources.instituteId, instituteId), eq(aiQuestionDrafts.status, "pending_review")));

  const keep = new Map<string, { id: string; createdAt: Date }>();
  const rejectIds: string[] = [];
  const ordered = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  for (const row of ordered) {
    const key = draftIdentity(row.stemEn);
    if (!key) continue;
    const existing = keep.get(key);
    if (!existing) {
      keep.set(key, { id: row.id, createdAt: row.createdAt });
      continue;
    }
    rejectIds.push(row.id);
  }
  for (const id of rejectIds) {
    await db.update(aiQuestionDrafts).set({ status: "rejected" }).where(eq(aiQuestionDrafts.id, id));
  }
  return rejectIds.length;
}
