import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { error, json } from "@/lib/http";

const DEMO_EMAILS = {
  admin: process.env.DEMO_ADMIN_EMAIL ?? "admin@miqyas.local",
  teacher: process.env.DEMO_TEACHER_EMAIL ?? "teacher@miqyas.local",
  student: process.env.DEMO_STUDENT_EMAIL ?? "student1@miqyas.local",
} as const;

export async function POST(request: Request) {
  // Demo sign-in is exempt from the password lockout. Do not read or write login_attempts here.
  const body = (await request.json().catch(() => ({}))) as { role?: string };
  const role = body.role === "teacher" || body.role === "student" ? body.role : "admin";
  const email = DEMO_EMAILS[role];
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!rows[0]) return error("Demo account is not seeded. Run npm run db:setup.", 500);
  await createSession(rows[0].id);
  return json({ ok: true, role: rows[0].role });
}
