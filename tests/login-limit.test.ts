import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { loginAttempts } from "../src/db/schema";
import { readFileSync } from "node:fs";
import { clearLoginFailures, loginLock, LOGIN_IP_LIMIT, recordLoginFailure } from "../src/lib/login-limit";
import { DB_SKIP } from "./db-skip";
import { createLoginUser, removeLoginUser } from "./login-harness";

const email = "qa-login-limit@miqyas.local";
const ip = "203.0.113.40";

describe("login rate limit", { skip: DB_SKIP }, () => {
  after(async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });

  it("locks after 5 failures for the email and IP pair and clears on success", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    for (let i = 0; i < 4; i += 1) await recordLoginFailure(email, ip);
    assert.equal(await loginLock(email, ip), null);
    await recordLoginFailure(email, ip);
    const locked = await loginLock(email, ip);
    assert.ok(locked);
    assert.ok(locked.retryAfter > 0);
    assert.ok(Date.parse(locked.lockedUntil) > Date.now());
    assert.equal(await loginLock(email, "198.51.100.9"), null);
    await clearLoginFailures(email);
    assert.equal(await loginLock(email, ip), null);
  });

  it("normalizes email case for the pair lock", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    for (let i = 0; i < 5; i += 1) await recordLoginFailure("QA-Login-Limit@Miqyas.Local", ip);
    const locked = await loginLock("qa-login-limit@miqyas.local", ip);
    assert.ok(locked);
    await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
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

  it("does not lock an IP after 5 failures across emails", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    for (let i = 0; i < 5; i += 1) await recordLoginFailure(`qa-login-limit-${i}@miqyas.local`, ip);
    const locked = await loginLock("someone-else@miqyas.local", ip);
    assert.equal(locked, null);
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });

  it("locks an IP after the higher spray ceiling", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    for (let i = 0; i < LOGIN_IP_LIMIT; i += 1) await recordLoginFailure(`qa-login-spray-${i}@miqyas.local`, ip);
    const locked = await loginLock("someone-else@miqyas.local", ip);
    assert.ok(locked);
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });

  it("lets another user sign in from the same IP after 5 failures on one email", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping shared-IP login test: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running it.");
      return;
    }
    const sharedIp = "203.0.113.88";
    const victim = await createLoginUser("teacher");
    const other = await createLoginUser("student");
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, sharedIp));
    try {
      for (let i = 0; i < 5; i += 1) {
        const failed = await fetch(`${origin}/api/auth/login`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": sharedIp },
          body: JSON.stringify({ email: victim.email, password: "wrong-password" }),
        });
        assert.ok(failed.status === 401 || failed.status === 429);
        const body = (await failed.json()) as { error?: string };
        if (failed.status === 401) assert.equal(body.error, "Invalid email or password");
      }
      const locked = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": sharedIp },
        body: JSON.stringify({ email: victim.email, password: victim.password }),
      });
      assert.equal(locked.status, 429);

      const unknown = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.89" },
        body: JSON.stringify({ email: "nobody-here@miqyas.local", password: "wrong-password" }),
      });
      const knownWrong = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.90" },
        body: JSON.stringify({ email: other.email, password: "wrong-password" }),
      });
      assert.equal(unknown.status, 401);
      assert.equal(knownWrong.status, 401);
      assert.equal(((await unknown.json()) as { error?: string }).error, "Invalid email or password");
      assert.equal(((await knownWrong.json()) as { error?: string }).error, "Invalid email or password");

      const otherLogin = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": sharedIp },
        body: JSON.stringify({ email: other.email, password: other.password }),
      });
      assert.equal(otherLogin.status, 200, await otherLogin.text());
    } finally {
      await db.delete(loginAttempts).where(eq(loginAttempts.ip, sharedIp));
      await db.delete(loginAttempts).where(eq(loginAttempts.email, "nobody-here@miqyas.local"));
      await removeLoginUser(victim.id, victim.email);
      await removeLoginUser(other.id, other.email);
    }
  });
});
