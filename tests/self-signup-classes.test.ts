import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import {
  academyClasses,
  chapters,
  grades,
  institutes,
  loginAttempts,
  questions,
  sessions,
  subjects,
  users,
} from "../src/db/schema";
import { archiveAcademyClass, createAcademyClass } from "../src/lib/academy-classes";
import type { SessionUser } from "../src/lib/auth";
import { loadCatalog } from "../src/lib/catalog";
import { loadClassShelf } from "../src/lib/coverage";
import { signupTrialDays } from "../src/lib/pilot-pricing";
import { createAcademyAccount, SIGNUP_GENERIC_ERROR, validateSignup } from "../src/lib/signup";
import { DB_SKIP } from "./db-skip";
import { clearLocalLoginLocks } from "./login-harness";

const origin = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";
const createdInstituteIds: string[] = [];
const createdEmails: string[] = [];
const createdIps: string[] = [];

function asUser(row: typeof users.$inferSelect, institute: typeof institutes.$inferSelect): SessionUser {
  return {
    id: row.id,
    instituteId: row.instituteId,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    instituteName: institute.name,
    instituteCity: institute.city,
    instituteCountry: institute.country,
    subscriptionPlan: institute.subscriptionPlan,
    subscriptionExpiresAt: institute.subscriptionExpiresAt,
    maxPapersQuota: institute.maxPapersQuota,
    accountStatus: institute.accountStatus,
    trialEndsAt: institute.trialEndsAt,
  };
}

async function cleanupInstitute(instituteId: string) {
  const ownedGrades = await db.select({ id: grades.id }).from(grades).where(eq(grades.ownerInstituteId, instituteId));
  const gradeIds = ownedGrades.map((row) => row.id);
  if (gradeIds.length) {
    const subjectRows = await db.select({ id: subjects.id }).from(subjects).where(inArray(subjects.gradeId, gradeIds));
    const subjectIds = subjectRows.map((row) => row.id);
    if (subjectIds.length) {
      const chapterRows = await db.select({ id: chapters.id }).from(chapters).where(inArray(chapters.subjectId, subjectIds));
      const chapterIds = chapterRows.map((row) => row.id);
      if (chapterIds.length) await db.delete(questions).where(inArray(questions.chapterId, chapterIds));
    }
  }
  await db.delete(questions).where(eq(questions.instituteId, instituteId));
  await db.delete(academyClasses).where(eq(academyClasses.instituteId, instituteId));
  if (gradeIds.length) await db.delete(grades).where(inArray(grades.id, gradeIds));
  const members = await db.select({ id: users.id }).from(users).where(eq(users.instituteId, instituteId));
  for (const member of members) await db.delete(sessions).where(eq(sessions.userId, member.id));
  await db.delete(users).where(eq(users.instituteId, instituteId));
  await db.delete(institutes).where(eq(institutes.id, instituteId));
}

describe("self-signup rules", () => {
  it("defaults the trial to 14 days when PILOT_TRIAL_DAYS is unset", () => {
    if (!process.env.PILOT_TRIAL_DAYS) assert.equal(signupTrialDays(), 14);
    const source = readFileSync(new URL("../src/lib/pilot-pricing.ts", import.meta.url), "utf8");
    assert.match(source, /Adnan sets/);
    const signup = readFileSync(new URL("../src/lib/signup.ts", import.meta.url), "utf8");
    assert.match(signup, /TODO: send email verification/);
    const route = readFileSync(new URL("../src/app/api/auth/signup/route.ts", import.meta.url), "utf8");
    assert.match(route, /login-limit/);
    const pricing = readFileSync(new URL("../src/app/(marketing)/pricing/page.tsx", import.meta.url), "utf8");
    assert.match(pricing, /\/signup/);
    assert.equal(pricing.includes("/login?next=/upgrade"), false);
  });

  it("rejects mismatched passwords and short academy names", () => {
    const mismatch = validateSignup({
      academyName: "North Academy",
      adminFullName: "Amina Khan",
      email: "amina@example.com",
      password: "longenough",
      confirmPassword: "different",
    });
    assert.equal(mismatch.ok, false);
    const short = validateSignup({
      academyName: "A",
      adminFullName: "Amina Khan",
      email: "amina@example.com",
      password: "longenough",
      confirmPassword: "longenough",
    });
    assert.equal(short.ok, false);
  });
});

describe("self-signup and academy classes", { skip: DB_SKIP }, () => {
  after(async () => {
    for (const id of createdInstituteIds) await cleanupInstitute(id);
    for (const email of createdEmails) await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
    for (const ip of createdIps) await db.delete(loginAttempts).where(eq(loginAttempts.ip, ip));
  });

  it("creates a trial academy and keeps two academies isolated", async () => {
    const stamp = Date.now();
    const first = await createAcademyAccount({
      academyName: `QA Academy A ${stamp}`,
      adminFullName: "Admin A",
      email: `qa-signup-a-${stamp}@miqyas.local`,
      password: "MiqyasPro-Test-2026",
      city: "Lahore",
      phone: null,
    });
    const second = await createAcademyAccount({
      academyName: `QA Academy B ${stamp}`,
      adminFullName: "Admin B",
      email: `qa-signup-b-${stamp}@miqyas.local`,
      password: "MiqyasPro-Test-2026",
      city: "",
      phone: null,
    });
    createdInstituteIds.push(first.institute.id, second.institute.id);
    createdEmails.push(first.user.email, second.user.email);

    assert.equal(first.institute.accountStatus, "trial");
    assert.ok(first.institute.trialEndsAt);
    const days = Math.round((first.institute.trialEndsAt!.getTime() - first.institute.createdAt.getTime()) / (24 * 60 * 60 * 1000));
    assert.equal(days, signupTrialDays());

    const userA = asUser(first.user, first.institute);
    const userB = asUser(second.user, second.institute);
    const created = await createAcademyClass(userA, { label: `Academy A Class ${stamp}`, level: "9", board: "Punjab" });
    assert.equal("academyClass" in created && Boolean(created.academyClass), true);
    const teacherDenied = await createAcademyClass({ ...userA, role: "teacher" }, { label: "Nope", level: "9" });
    assert.equal("status" in teacherDenied && teacherDenied.status, 403);

    const shelfA = await loadClassShelf(userA);
    const shelfB = await loadClassShelf(userB);
    assert.equal(shelfA.some((item) => item.own && item.name === `Academy A Class ${stamp}`), true);
    assert.equal(shelfB.some((item) => item.name === `Academy A Class ${stamp}`), false);

    const { loadDashboardData } = await import("../src/lib/dashboard-data");
    const dashB = await loadDashboardData(userB);
    assert.equal(dashB.recentImports.length, 0);

    const catalogA = await loadCatalog(first.institute.id);
    const catalogB = await loadCatalog(second.institute.id);
    const publicCatalog = await loadCatalog();
    const gradeName = `Academy A Class ${stamp}`;
    assert.equal(catalogA.some((curriculum) => curriculum.grades.some((grade) => grade.nameEn === gradeName)), true);
    assert.equal(catalogB.some((curriculum) => curriculum.grades.some((grade) => grade.nameEn === gradeName)), false);
    assert.equal(publicCatalog.some((curriculum) => curriculum.grades.some((grade) => grade.nameEn === gradeName)), false);

    const academyClass = "academyClass" in created ? created.academyClass : null;
    assert.ok(academyClass);
    const chapter = (
      await db
        .select({ id: chapters.id })
        .from(chapters)
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .where(eq(subjects.gradeId, academyClass.gradeId))
        .limit(1)
    )[0];
    assert.ok(chapter);
    const curriculum = (await db.select({ curriculumId: grades.curriculumId }).from(grades).where(eq(grades.id, academyClass.gradeId)).limit(1))[0];
    const type = (await db.select({ id: questions.questionTypeId }).from(questions).limit(1))[0];
    await db.insert(questions).values({
      chapterId: chapter.id,
      curriculumId: curriculum.curriculumId,
      questionTypeId: type.id,
      stemEn: `QA academy class question ${stamp}`,
      ownerScope: "private",
      instituteId: first.institute.id,
      isCustom: true,
    });
    const archived = await archiveAcademyClass(userA, academyClass.id);
    assert.equal("archived" in archived && archived.archived, true);
    const hidden = await loadClassShelf(userA);
    assert.equal(hidden.some((item) => item.name === gradeName), false);
  });

  it("signs up through the public API, rejects duplicates, and rate-limits", async (t) => {
    if (!origin) {
      t.skip("Skipping signup route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    await clearLocalLoginLocks();
    const stamp = Date.now();
    const email = `qa-signup-route-${stamp}@miqyas.local`;
    const ip = `203.0.113.${(stamp % 200) + 1}`;
    createdEmails.push(email);
    createdIps.push(ip);

    const happy = await fetch(`${origin}/api/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({
        academyName: `QA Route Academy ${stamp}`,
        adminFullName: "Route Admin",
        email,
        password: "MiqyasPro-Test-2026",
        confirmPassword: "MiqyasPro-Test-2026",
        city: "Islamabad",
      }),
    });
    const happyText = await happy.text();
    assert.equal(happy.status, 200, happyText);
    const happyJson = JSON.parse(happyText) as { academy: { id: string; accountStatus: string }; next: string };
    createdInstituteIds.push(happyJson.academy.id);
    assert.equal(happyJson.academy.accountStatus, "trial");
    assert.equal(happyJson.next, "/dashboard");
    const cookie = (happy.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    assert.ok(cookie.includes("miqyas_session"));

    const me = await fetch(`${origin}/api/auth/me`, { headers: { cookie } });
    const meJson = await me.json();
    assert.equal(meJson.user?.email, email);
    assert.equal(meJson.user?.role, "admin");

    const guide = await fetch(`${origin}/api/guide`, { headers: { cookie } });
    const guideJson = await guide.json();
    assert.equal(guideJson.progress?.currentStep, 1);

    const billing = await fetch(`${origin}/api/billing/status`, { headers: { cookie } });
    const billingJson = await billing.json();
    assert.equal(billingJson.account?.status, "trial");

    const duplicate = await fetch(`${origin}/api/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.210" },
      body: JSON.stringify({
        academyName: "Another Academy",
        adminFullName: "Other Admin",
        email,
        password: "MiqyasPro-Test-2026",
        confirmPassword: "MiqyasPro-Test-2026",
      }),
    });
    const duplicateJson = await duplicate.json();
    assert.equal(duplicate.status, 409);
    assert.equal(duplicateJson.error, SIGNUP_GENERIC_ERROR);

    const limitIp = "203.0.113.211";
    createdIps.push(limitIp);
    for (let i = 0; i < 5; i += 1) {
      const failed = await fetch(`${origin}/api/auth/signup`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": limitIp },
        body: JSON.stringify({
          academyName: "X",
          adminFullName: "Y",
          email: `qa-signup-limit-${stamp}-${i}@miqyas.local`,
          password: "short",
          confirmPassword: "short",
        }),
      });
      createdEmails.push(`qa-signup-limit-${stamp}-${i}@miqyas.local`);
      assert.ok(failed.status === 400 || failed.status === 429);
    }
    const locked = await fetch(`${origin}/api/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": limitIp },
      body: JSON.stringify({
        academyName: "Locked Academy",
        adminFullName: "Locked Admin",
        email: `qa-signup-locked-${stamp}@miqyas.local`,
        password: "MiqyasPro-Test-2026",
        confirmPassword: "MiqyasPro-Test-2026",
      }),
    });
    createdEmails.push(`qa-signup-locked-${stamp}@miqyas.local`);
    assert.equal(locked.status, 429);
  });

  it("lets an academy admin create a class and returns 403 for a teacher", async (t) => {
    if (!origin) {
      t.skip("Skipping class route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    await clearLocalLoginLocks();
    const stamp = Date.now();
    const email = `qa-class-admin-${stamp}@miqyas.local`;
    createdEmails.push(email);
    const signup = await fetch(`${origin}/api/auth/signup`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.212" },
      body: JSON.stringify({
        academyName: `QA Class Academy ${stamp}`,
        adminFullName: "Class Admin",
        email,
        password: "MiqyasPro-Test-2026",
        confirmPassword: "MiqyasPro-Test-2026",
      }),
    });
    const signupJson = await signup.json();
    assert.equal(signup.status, 200, JSON.stringify(signupJson));
    createdInstituteIds.push(signupJson.academy.id);
    const adminCookie = (signup.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    const created = await fetch(`${origin}/api/classes`, {
      method: "POST",
      headers: { cookie: adminCookie, "content-type": "application/json" },
      body: JSON.stringify({ label: `Route Class ${stamp}`, level: "10", board: "Punjab" }),
    });
    assert.equal(created.status, 201, await created.text());

    const teacherLogin = await fetch(`${origin}/api/auth/demo`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: "teacher" }),
    });
    assert.equal(teacherLogin.status, 200);
    const teacherCookie = (teacherLogin.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const denied = await fetch(`${origin}/api/classes`, {
      method: "POST",
      headers: { cookie: teacherCookie, "content-type": "application/json" },
      body: JSON.stringify({ label: "Teacher Class", level: "9", board: "Punjab" }),
    });
    assert.equal(denied.status, 403);
  });
});
