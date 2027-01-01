import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";
import { error, json, readJson } from "@/lib/http";
import { clearLoginFailures, clientIp, loginLock, recordLoginFailure } from "@/lib/login-limit";

function lockedResponse(lock: { lockedUntil: string; retryAfter: number }) {
  return new Response(
    JSON.stringify({
      error: "Too many sign-in attempts. Try again later.",
      retryAfter: lock.retryAfter,
      lockedUntil: lock.lockedUntil,
    }),
    {
      status: 429,
      headers: {
        "content-type": "application/json",
        "retry-after": String(lock.retryAfter),
      },
    },
  );
}

export async function POST(request: Request) {
  const parsed = await readJson<{ email?: string; password?: string }>(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  if (!email || !password) return error("Email and password are required");

  const ip = clientIp(request);
  const existing = await loginLock(email, ip);
  if (existing) return lockedResponse(existing);

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await recordLoginFailure(email, ip);
    const lock = await loginLock(email, ip);
    if (lock) return lockedResponse(lock);
    return error("Invalid email or password", 401);
  }

  await clearLoginFailures(email);
  await createSession(user.id);
  return json({ ok: true, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role } });
}
