import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { error, json } from "@/lib/http";

export async function POST() {
  const email = process.env.DEMO_ADMIN_EMAIL ?? "admin@miqyas.local";
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!rows[0]) return error("Demo admin is not seeded. Run npm run db:setup.", 500);
  await createSession(rows[0].id);
  return json({ ok: true });
}
