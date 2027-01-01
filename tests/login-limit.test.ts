import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { loginAttempts } from "../src/db/schema";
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

  it("locks an IP after 5 failures across emails", async () => {
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
    for (let i = 0; i < 5; i += 1) await recordLoginFailure(`qa-login-limit-${i}@miqyas.local`, ip);
    const locked = await loginLock("someone-else@miqyas.local", ip);
    assert.ok(locked);
    await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });
});
