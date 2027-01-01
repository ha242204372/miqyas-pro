import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { DEMO_EMAILS, demoRoleAllowed, isDemoRole } from "@/lib/demo-login";
import { error, json } from "@/lib/http";

export async function POST(request: Request) {
  // Demo sign-in is exempt from the password lockout. Do not read or write login_attempts here.
  const body = (await request.json().catch(() => ({}))) as { role?: string };
  const requested = typeof body.role === "string" ? body.role : "admin";
  if (!isDemoRole(requested)) return error("Unknown demo role.", 400);
  if (!demoRoleAllowed(requested)) return error("Platform demo sign-in is disabled.", 403);
  const email = DEMO_EMAILS[requested];
  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!rows[0]) return error("Demo account is not seeded. Run npm run db:setup.", 500);
  await createSession(rows[0].id);
  return json({ ok: true, role: rows[0].role });
}
