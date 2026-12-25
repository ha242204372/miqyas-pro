import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";
import { error, json, readJson } from "@/lib/http";

export async function POST(request: Request) {
  const parsed = await readJson<{ email?: string; password?: string }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !password) return error("Email and password are required");

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return error("Invalid email or password", 401);
  }
  await createSession(user.id);
  return json({ ok: true, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role } });
}
