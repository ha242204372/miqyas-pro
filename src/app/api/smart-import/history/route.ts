import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { importBatches } from "@/db/schema";
import { json, withImporter } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const batches = await db
    .select()
    .from(importBatches)
    .where(eq(importBatches.instituteId, auth.user.instituteId))
    .orderBy(desc(importBatches.createdAt))
    .limit(50);
  return json({ batches });
}
