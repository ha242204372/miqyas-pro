import { and, eq, gte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

export const LOGIN_LIMIT = 5;
export const LOGIN_IP_LIMIT = 50;
export const SIGNUP_IP_LIMIT = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export function normalizeLoginEmail(email: string) {
  return email.trim().toLowerCase();
}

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

function lockFromHits(hits: { attemptedAt: Date }[], limit: number, now: Date) {
  if (hits.length < limit) return null;
  const ordered = [...hits].sort((a, b) => a.attemptedAt.getTime() - b.attemptedAt.getTime());
  const unlockAt = new Date(ordered[ordered.length - limit].attemptedAt.getTime() + LOGIN_WINDOW_MS);
  const retryAfter = Math.max(1, Math.ceil((unlockAt.getTime() - now.getTime()) / 1000));
  return { lockedUntil: unlockAt.toISOString(), retryAfter };
}

export async function loginLock(email: string, ip: string, now = new Date()) {
  const normalized = normalizeLoginEmail(email);
  const since = windowStart(now);
  const rows = await db
    .select({ attemptedAt: loginAttempts.attemptedAt, email: loginAttempts.email, ip: loginAttempts.ip })
    .from(loginAttempts)
    .where(and(gte(loginAttempts.attemptedAt, since), or(eq(loginAttempts.email, normalized), eq(loginAttempts.ip, ip))));

  const pairHits = rows.filter((row) => normalizeLoginEmail(row.email) === normalized && row.ip === ip);
  const ipHits = rows.filter((row) => row.ip === ip);
  return lockFromHits(pairHits, LOGIN_LIMIT, now) ?? lockFromHits(ipHits, LOGIN_IP_LIMIT, now);
}

/** Public signup stays IP-limited at 5 failures, independent of the login pair lock. */
export async function signupLock(ip: string, now = new Date()) {
  const since = windowStart(now);
  const rows = await db
    .select({ attemptedAt: loginAttempts.attemptedAt })
    .from(loginAttempts)
    .where(and(gte(loginAttempts.attemptedAt, since), eq(loginAttempts.ip, ip)));
  return lockFromHits(rows, SIGNUP_IP_LIMIT, now);
}

export async function recordLoginFailure(email: string, ip: string) {
  await db.insert(loginAttempts).values({ email: normalizeLoginEmail(email), ip });
}

export async function clearLoginFailures(email: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.email, normalizeLoginEmail(email)));
}

export async function pruneLoginFailures(now = new Date()) {
  await db.delete(loginAttempts).where(sql`${loginAttempts.attemptedAt} < ${windowStart(now)}`);
}
