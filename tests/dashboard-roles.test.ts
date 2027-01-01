import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canImportQuestions } from "../src/lib/import-roles";
import { loadDashboardData } from "../src/lib/dashboard-data";
import { db } from "../src/db";
import { users } from "../src/db/schema";
import { eq } from "drizzle-orm";
import { DB_SKIP } from "./db-skip";
import { createLoginUser, removeLoginUser } from "./login-harness";

describe("dashboard role gating", () => {
  it("keeps Import off the student role", () => {
    assert.equal(canImportQuestions("student"), false);
    assert.equal(canImportQuestions("admin"), true);
    assert.equal(canImportQuestions("teacher"), true);
  });

  it("loads real dashboard figures for the seeded admin", { skip: DB_SKIP }, async () => {
    const admin = (await db.select().from(users).where(eq(users.email, "admin@miqyas.local")).limit(1))[0];
    assert.ok(admin);
    const data = await loadDashboardData({
      id: admin.id,
      instituteId: admin.instituteId,
      fullName: admin.fullName,
      email: admin.email,
      role: admin.role,
      instituteName: "Miqyas Demo Academy",
      instituteCity: "Lahore",
      instituteCountry: "PK",
      subscriptionPlan: "pro",
      subscriptionExpiresAt: new Date("2030-01-01"),
      maxPapersQuota: 50,
    });
    assert.equal(typeof data.metrics.questions, "number");
    assert.ok(data.metrics.questions > 0);
    assert.equal(data.role, "admin");
    assert.equal(data.empty.practiceAnswered, true);
    assert.equal(data.empty.dayStreak, true);
  });

  it("redirects a student away from /import and hides Import when the app is running", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping dashboard route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const account = await createLoginUser("student");
    const login = await fetch(`${origin}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: account.email, password: account.password }),
    });
    try {
      assert.equal(login.status, 200);
      const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
      const page = await fetch(`${origin}/import`, { headers: { cookie }, redirect: "manual" });
      assert.ok(page.status === 307 || page.status === 302 || page.status === 403);
      const dash = await fetch(`${origin}/api/dashboard`, { headers: { cookie } });
      assert.equal(dash.status, 200);
      const body = await dash.json();
      assert.equal(body.role, "student");
      assert.equal(Array.isArray(body.recentImports) && body.recentImports.length === 0, true);
    } finally {
      await removeLoginUser(account.id, account.email);
    }
  });
});
