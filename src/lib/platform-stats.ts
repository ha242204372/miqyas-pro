import { count } from "drizzle-orm";
import { db } from "@/db";
import { questions } from "@/db/schema";
import { FALLBACK_STATS } from "@/lib/landing-content";
import { listReadyCatalog } from "@/lib/ready-papers";

export type PlatformStats = {
  questions: number;
  readyPapers: number;
};

export async function loadPlatformStats(): Promise<PlatformStats> {
  try {
    const [questionCount] = await db.select({ value: count() }).from(questions);
    const catalog = await listReadyCatalog();
    const readyPapers = catalog.reduce((sum, board) => sum + board.paperCount, 0);
    return {
      questions: questionCount?.value || FALLBACK_STATS.questions,
      readyPapers: readyPapers || FALLBACK_STATS.readyPapers,
    };
  } catch {
    return { ...FALLBACK_STATS };
  }
}

export function formatStat(value: number) {
  return `${value.toLocaleString("en-US")}+`;
}
