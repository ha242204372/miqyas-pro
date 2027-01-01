import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { readyPapers } from "@/db/schema";
import { json } from "@/lib/http";

export async function GET() {
  const rows = await db
    .select()
    .from(readyPapers)
    .where(eq(readyPapers.isPublic, true))
    .orderBy(desc(readyPapers.createdAt));
  return json({ papers: rows });
}
