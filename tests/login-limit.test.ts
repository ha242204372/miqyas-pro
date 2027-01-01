import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { loginAttempts } from "../src/db/schema";
import { readFileSync } from "node:fs";
import { clearLoginFailures, loginLock, recordLoginFailure } from "../src/lib/login-limit";
import { DB_SKIP } from "./db-skip";

const email = "qa-login-limit@miqyas.local";
const ip = "203.0.113.40";

describe("login rate limit", { skip: DB_SKIP }, () => {
  after(async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });

  it("locks after 5 failures for the email and clears on success", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    for (let i = 0; i < 4; i += 1) await recordLoginFailure(email, ip);
    assert.equal(await loginLock(email, "198.51.100.9"), null);
    await recordLoginFailure(email, ip);
    const locked = await loginLock(email, "198.51.100.9");
    assert.ok(locked);
    assert.ok(locked.retryAfter > 0);
    assert.ok(Date.parse(locked.lockedUntil) > Date.now());
    await clearLoginFailures(email);
    assert.equal(await loginLock(email, "198.51.100.9"), null);
  });

  it("keeps the demo route off the password limiter", () => {
    const source = readFileSync("src/app/api/auth/demo/route.ts", "utf8");
    assert.equal(source.includes("login-limit"), false);
    assert.equal(source.includes("loginAttempts"), false);
  });

  it("lets each demo role sign in quickly after 5 failed password logins", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping demo lockout test: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running it.");
      return;
    }
    const ip = "203.0.113.77";
    const lockEmail = "qa-lockout@miqyas.local";
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    await db.delete(loginAttempts).where(eq(loginAttempts.email, lockEmail));
    for (let i = 0; i < 5; i += 1) {
      const failed = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ email: lockEmail, password: "wrong-password" }),
      });
      assert.ok(failed.status === 401 || failed.status === 429);
    }
    const locked = await fetch(`${origin}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ email: lockEmail, password: "wrong-password" }),
    });
    assert.equal(locked.status, 429);
    for (const role of ["admin", "sub_admin", "teacher", "student"] as const) {
      const started = Date.now();
      const demoResponse: Response = await fetch(`${origin}/api/auth/demo`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": ip },
        body: JSON.stringify({ role }),
      });
      assert.equal(demoResponse.status, 200, await demoResponse.text());
      assert.ok(Date.now() - started < 3000, `${role} demo login took too long`);
    }
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    await db.delete(loginAttempts).where(eq(loginAttempts.email, lockEmail));
  });

  it("locks an IP after 5 failures across emails", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    for (let i = 0; i < 5; i += 1) await recordLoginFailure(`qa-login-limit-${i}@miqyas.local`, ip);
    const locked = await loginLock("someone-else@miqyas.local", ip);
    assert.ok(locked);
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });
});
