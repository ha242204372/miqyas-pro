import { and, eq, gte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

export const LOGIN_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 128);
  return "unknown";
}

function windowStart(now = new Date()) {
  return new Date(now.getTime() - LOGIN_WINDOW_MS);
}

export async function loginLock(email: string, ip: string, now = new Date()) {
  const since = windowStart(now);
  const rows = await db
    .select({ attemptedAt: loginAttempts.attemptedAt, email: loginAttempts.email, ip: loginAttempts.ip })
    .from(loginAttempts)
    .where(and(gte(loginAttempts.attemptedAt, since), or(eq(loginAttempts.email, email), eq(loginAttempts.ip, ip))));

  const emailHits = rows.filter((row) => row.email === email).sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime());
  const ipHits = rows.filter((row) => row.ip === ip).sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime());
  const lockedHits = emailHits.length >= LOGIN_LIMIT ? emailHits : ipHits.length >= LOGIN_LIMIT ? ipHits : null;
  if (!lockedHits) return null;

  const unlockAt = new Date(lockedHits[lockedHits.length - LOGIN_LIMIT].attemptedAt.getTime() + LOGIN_WINDOW_MS);
  const retryAfter = Math.max(1, Math.ceil((unlockAt.getTime() - now.getTime()) / 1000));
  return { lockedUntil: unlockAt.toISOString(), retryAfter };
}

export async function recordLoginFailure(email: string, ip: string) {
  await db.insert(loginAttempts).values({ email, ip });
}

export async function clearLoginFailures(email: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
}

export async function pruneLoginFailures(now = new Date()) {
  await db.delete(loginAttempts).where(sql`${loginAttempts.attemptedAt} < ${windowStart(now)}`);
}
