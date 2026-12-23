import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { institutes, sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "miqyas_session";
const SESSION_DAYS = 14;

export type SessionUser = {
  id: string;
  instituteId: string;
  fullName: string;
  email: string;
  role: "admin" | "sub_admin" | "teacher" | "student";
  instituteName: string;
  instituteCity: string;
  instituteCountry: string;
  subscriptionPlan: string;
  subscriptionExpiresAt: Date;
  maxPapersQuota: number;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, passwordHash: string) {
  return bcrypt.compare(password, passwordHash);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return token;
}

export async function destroySession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  cookieStore.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const rows = await db
      .select({
        id: users.id,
        instituteId: users.instituteId,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        instituteName: institutes.name,
        instituteCity: institutes.city,
        instituteCountry: institutes.country,
        subscriptionPlan: institutes.subscriptionPlan,
        subscriptionExpiresAt: institutes.subscriptionExpiresAt,
        maxPapersQuota: institutes.maxPapersQuota,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .innerJoin(institutes, eq(users.instituteId, institutes.id))
      .where(
        and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())),
      )
      .limit(1);
    if (rows[0]) return rows[0];
  }

  if (allowDevExploration()) {
    return getDemoAdmin();
  }
  return null;
}

export function allowDevExploration() {
  return (
    process.env.ALLOW_DEV_EXPLORATION === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

export async function getDemoAdmin(): Promise<SessionUser | null> {
  const email = process.env.DEMO_ADMIN_EMAIL ?? "admin@miqyas.local";
  const rows = await db
    .select({
      id: users.id,
      instituteId: users.instituteId,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      instituteName: institutes.name,
      instituteCity: institutes.city,
      instituteCountry: institutes.country,
      subscriptionPlan: institutes.subscriptionPlan,
      subscriptionExpiresAt: institutes.subscriptionExpiresAt,
      maxPapersQuota: institutes.maxPapersQuota,
    })
    .from(users)
    .innerJoin(institutes, eq(users.instituteId, institutes.id))
    .where(eq(users.email, email))
    .limit(1);
  return rows[0] ?? null;
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("UNAUTHENTICATED");
  }
  return user;
}
