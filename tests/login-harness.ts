import { randomBytes } from "node:crypto";
import { and, eq, gte, inArray, like } from "drizzle-orm";
import { db } from "../src/db";
import { loginAttempts, sessions, users } from "../src/db/schema";
import { hashPassword } from "../src/lib/auth";

const LOCAL_IPS = ["::1", "127.0.0.1"];
const TEST_EMAIL_PREFIX = "qa-login-";

/**
 * Test-only. Clears password-lock rows for the local loopback addresses so a
 * manual QA lock on ::1 or 127.0.0.1 cannot fail the route tests. Production
 * login code does not call this and does not exempt any origin.
 */
export async function clearLocalLoginLocks() {
  await db.delete(loginAttempts).where(inArray(loginAttempts.ip, LOCAL_IPS));
}

export async function clearTestLoginRows(email: string) {
  await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
}

export async function createLoginUser(role: "admin" | "teacher" | "student") {
  const admin = (await db.select().from(users).where(eq(users.email, "admin@miqyas.local")).limit(1))[0];
  if (!admin) throw new Error("Seeded admin is required before login route tests.");
  const email = `${TEST_EMAIL_PREFIX}${role}-${randomBytes(4).toString("hex")}@miqyas.local`;
  const password = "MiqyasPro-Test-2026";
  await clearLocalLoginLocks();
  await clearTestLoginRows(email);
  const inserted = (
    await db
      .insert(users)
      .values({
        instituteId: admin.instituteId,
        fullName: `QA ${role}`,
        email,
        passwordHash: await hashPassword(password),
        role,
      })
      .returning()
  )[0];
  return { id: inserted.id, email, password };
}

export async function removeLoginUser(userId: string, email: string) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
  await clearTestLoginRows(email);
}

export async function clearRecentLocalTestLocks() {
  const since = new Date(Date.now() - 15 * 60 * 1000);
  await db
    .delete(loginAttempts)
    .where(and(inArray(loginAttempts.ip, LOCAL_IPS), like(loginAttempts.email, `${TEST_EMAIL_PREFIX}%`), gte(loginAttempts.attemptedAt, since)));
}
