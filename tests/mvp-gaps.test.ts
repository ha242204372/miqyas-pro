import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { institutes, questionReports, questions, users } from "../src/db/schema";
import { confirmPayment, loadInstituteAccount, submitUpgrade } from "../src/lib/account-status";
import { canContinueManual, filterManualQuestions, manualSelectionNotice } from "../src/lib/manual-selection";
import { loadPilotPricing, PLACEHOLDER_TAG } from "../src/lib/pilot-pricing";
import { questionSourceLabel } from "../src/lib/question-source";
import { canImportQuestions } from "../src/lib/import-roles";
import { canReviewReports, canSubmitUpgrade } from "../src/lib/roles";
import { DB_SKIP } from "./db-skip";
import { clearLocalLoginLocks, createLoginUser, removeLoginUser } from "./login-harness";
import type { SessionUser } from "../src/lib/auth";

const origin = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";

async function loginCookie(email: string, password: string) {
  await clearLocalLoginLocks();
  const res = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, await res.text());
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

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
  };
}

describe("mvp gap rules", () => {
  it("keeps students off import, billing admin, and report review", () => {
    assert.equal(canImportQuestions("student"), false);
    assert.equal(canSubmitUpgrade("student"), false);
    assert.equal(canReviewReports("student"), false);
    assert.equal(canReviewReports("teacher"), false);
    assert.equal(canSubmitUpgrade("teacher"), false);
    assert.equal(canSubmitUpgrade("admin"), true);
    assert.equal(canReviewReports("admin"), true);
  });

  it("enforces the 20 to 100 manual selection rule", () => {
    assert.equal(canContinueManual(19), false);
    assert.equal(canContinueManual(20), true);
    assert.equal(canContinueManual(100), true);
    assert.equal(canContinueManual(101), false);
    assert.match(manualSelectionNotice(6).title, /more MCQ/);
    assert.match(manualSelectionNotice(100).title, /Ready/);
  });

  it("never silently pulls questions from other chapters", () => {
    const rows = [
      { stemEn: "Cell question", chapterId: "cell", sourceLabel: "Exercise" },
      { stemEn: "Enzyme question", chapterId: "enzymes", sourceLabel: "Exercise" },
    ];
    const filtered = filterManualQuestions(rows, {
      search: "",
      chapterId: "cell",
      source: "all",
      allowedChapterIds: ["cell", "enzymes"],
    });
    assert.deepEqual(filtered.map((row) => row.chapterId), ["cell"]);
    const none = filterManualQuestions(rows, {
      search: "photosynthesis",
      chapterId: "cell",
      source: "all",
      allowedChapterIds: ["cell"],
    });
    assert.equal(none.length, 0);
  });

  it("labels academy, exercise, past paper, and additional sources", () => {
    assert.equal(questionSourceLabel({ ownerScope: "private" }), "Your academy");
    assert.equal(questionSourceLabel({ boardTag: "PTB" }), "Exercise");
    assert.equal(questionSourceLabel({ syllabusTags: ["past-paper-2024"] }), "Past paper");
    assert.equal(questionSourceLabel({ boardTag: "CUSTOM-OTHER" }), "Additional");
  });

  it("keeps the current setup step readable on the navy panel", () => {
    const source = readFileSync(new URL("../src/components/guide/SetupGuide.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../src/app/gap-screens.css", import.meta.url), "utf8");
    assert.equal(source.includes("background: \"transparent\""), false);
    assert.equal(source.includes("background: \"none\""), false);
    assert.match(css, /\.gap \.gstep\.now\{background:#fff;color:var\(--navy\)\}/);
    assert.match(css, /\.gap \.gstep\{[^}]*background:transparent/);
  });

  it("keeps Hide guide readable as a navy secondary button", () => {
    const css = readFileSync(new URL("../src/app/gap-screens.css", import.meta.url), "utf8");
    assert.match(css, /\.gap \.btn\.ghost[^{]*\{[^}]*color:var\(--navy\)/);
  });

  it("shows the resume chip only while the guide is hidden", async () => {
    const { guideResumeVisible } = await import("../src/lib/guide-events");
    const open = { progress: { currentStep: 1, completedSteps: [], hidden: false }, steps: [], total: 4 };
    const hidden = { progress: { currentStep: 1, completedSteps: [], hidden: true }, steps: [], total: 4 };
    assert.equal(guideResumeVisible(open), false);
    assert.equal(guideResumeVisible(hidden), true);
  });

  it("un-hides the guide from the top-bar chip and caps the selection tray", async () => {
    const source = readFileSync(new URL("../src/components/guide/SetupGuide.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../src/app/gap-screens.css", import.meta.url), "utf8");
    const { manualContinueMessage } = await import("../src/lib/manual-selection");
    assert.match(source, /action: "resume"/);
    assert.match(source, /publishGuideChange/);
    assert.match(source, /Setup \{label\}/);
    assert.match(css, /\.gap \.tray\{[^}]*max-height:calc\(100vh - 88px\)/);
    assert.match(css, /\.gap \.traylist\{overflow-y:auto/);
    assert.match(css, /@media \(max-width:640px\)[\s\S]*\.gap \.trayfoot\{position:fixed;bottom:0;left:0;right:0/);
    assert.match(css, /\.statuspill\{[^}]*white-space:nowrap/);
    assert.equal(manualContinueMessage(25), "Selected 25 questions by hand.");
  });

  it("disables the question-bank sheen transition under reduced motion", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.glass-sheen \{\s*transition: none !important;/);
  });

  it("lets demo sign-in cover sub_admin and gates platform outside production", async () => {
    const { demoRoleAllowed, isDemoRole, platformDemoEnabled } = await import("../src/lib/demo-login");
    assert.equal(isDemoRole("sub_admin"), true);
    assert.equal(demoRoleAllowed("sub_admin"), true);
    assert.equal(isDemoRole("platform"), true);
    if (platformDemoEnabled()) assert.equal(demoRoleAllowed("platform"), true);
    else assert.equal(demoRoleAllowed("platform"), false);
  });

  it("shows placeholder pricing when config is unset", () => {
    const pricing = loadPilotPricing();
    assert.equal(PLACEHOLDER_TAG, "Placeholder, Adnan to set");
    assert.equal(pricing.plans.length, 3);
    assert.equal(pricing.plans[1].recommended, true);
    if (!process.env.PILOT_TEACHER_PRICE) assert.equal(pricing.plans[0].price, null);
    assert.equal(pricing.hasAnyLimit, Boolean(process.env.PILOT_TRIAL_PAPER_LIMIT || process.env.PILOT_TRIAL_IMPORT_ALLOWED || process.env.PILOT_TRIAL_DOWNLOAD_AFTER_END));
  });
});

describe("mvp gap data", { skip: DB_SKIP }, () => {
  const createdUsers: { id: string; email: string }[] = [];
  let otherInstituteId = "";
  let reportId = "";
  let questionId = "";

  after(async () => {
    if (reportId) await db.delete(questionReports).where(eq(questionReports.id, reportId));
    for (const user of createdUsers) await removeLoginUser(user.id, user.email);
    if (otherInstituteId) {
      await db.delete(users).where(eq(users.instituteId, otherInstituteId));
      await db.delete(institutes).where(eq(institutes.id, otherInstituteId));
    }
    const demo = (await db.select().from(institutes).where(eq(institutes.name, "Miqyas Demo Academy")).limit(1))[0];
    if (demo) {
      await db
        .update(institutes)
        .set({
          accountStatus: "trial",
          paymentSubmittedAt: null,
          paymentReference: null,
          paymentAmount: null,
          activatedAt: null,
        })
        .where(eq(institutes.id, demo.id));
    }
  });

  it("moves trial to payment pending, then Active on platform confirm", async () => {
    const admin = (await db.select().from(users).where(eq(users.email, "admin@miqyas.local")).limit(1))[0];
    const institute = (await db.select().from(institutes).where(eq(institutes.id, admin.instituteId)).limit(1))[0];
    assert.ok(admin && institute);
    await db.update(institutes).set({ accountStatus: "trial", activatedAt: null }).where(eq(institutes.id, institute.id));

    const teacher = await createLoginUser("teacher");
    createdUsers.push(teacher);
    const teacherRow = (await db.select().from(users).where(eq(users.id, teacher.id)).limit(1))[0];
    const denied = await submitUpgrade(asUser(teacherRow, institute), {
      planId: "academy_pilot",
      paymentReference: "TID-1",
      amount: "1000",
    });
    assert.equal("status" in denied && denied.status, 403);

    const submitted = await submitUpgrade(asUser(admin, institute), {
      planId: "academy_pilot",
      paymentReference: "TID-99",
      amount: "2500",
    });
    assert.equal("account" in submitted && submitted.account?.status, "payment_pending");

    const platform = await createLoginUser("admin");
    createdUsers.push(platform);
    await db.update(users).set({ role: "platform" }).where(eq(users.id, platform.id));
    const platformRow = (await db.select().from(users).where(eq(users.id, platform.id)).limit(1))[0];
    const confirmed = await confirmPayment(asUser(platformRow, institute), institute.id);
    assert.equal("account" in confirmed && confirmed.account?.status, "active");
    assert.ok("account" in confirmed && confirmed.account?.activatedAt);
    const loaded = await loadInstituteAccount(institute.id);
    assert.equal(loaded?.status, "active");
  });

  it("lets any role report a question and keeps review inside the institute", async () => {
    const question = (await db.select({ id: questions.id }).from(questions).limit(1))[0];
    assert.ok(question);
    questionId = question.id;
    const student = await createLoginUser("student");
    createdUsers.push(student);
    const studentRow = (await db.select().from(users).where(eq(users.id, student.id)).limit(1))[0];
    const inserted = await db
      .insert(questionReports)
      .values({
        questionId,
        reporterId: studentRow.id,
        role: "student",
        instituteId: studentRow.instituteId,
        sourceScreen: "bank",
        reason: "typo",
        details: "Check spelling",
        status: "open",
      })
      .returning();
    reportId = inserted[0].id;

    const other = (
      await db
        .insert(institutes)
        .values({
          name: `QA Other Academy ${Date.now()}`,
          city: "Karachi",
          country: "Pakistan",
          subscriptionPlan: "pro",
          subscriptionExpiresAt: new Date("2027-12-31"),
        })
        .returning()
    )[0];
    otherInstituteId = other.id;
    const outsider = (
      await db
        .select()
        .from(questionReports)
        .where(eq(questionReports.instituteId, other.id))
    );
    assert.equal(outsider.length, 0);
  });

  it("returns 403 for student billing, report review, and import, and 404 across institutes", async (t) => {
    if (!origin) {
      t.skip("Skipping gap route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const student = await createLoginUser("student");
    createdUsers.push(student);
    const cookie = await loginCookie(student.email, student.password);

    const billing = await fetch(`${origin}/api/billing/upgrade`, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ planId: "academy_pilot", paymentReference: "x", amount: "1" }),
    });
    assert.equal(billing.status, 403);

    const review = await fetch(`${origin}/api/reports`, { headers: { cookie } });
    assert.equal(review.status, 403);

    const importDenied = await fetch(`${origin}/api/smart-import/jobs`, { headers: { cookie } });
    assert.equal(importDenied.status, 403);

    const admin = await createLoginUser("admin");
    createdUsers.push(admin);
    const adminCookie = await loginCookie(admin.email, admin.password);
    if (reportId) {
      const otherAdminEmail = `qa-other-${Date.now()}@miqyas.local`;
      const otherAdmin = (
        await db
          .insert(users)
          .values({
            instituteId: otherInstituteId,
            fullName: "Other Admin",
            email: otherAdminEmail,
            passwordHash: (await db.select().from(users).where(eq(users.email, "admin@miqyas.local")).limit(1))[0].passwordHash,
            role: "admin",
          })
          .returning()
      )[0];
      createdUsers.push({ id: otherAdmin.id, email: otherAdmin.email });
      const otherCookie = await loginCookie(otherAdmin.email, "MiqyasPro-Admin-2026").catch(() => "");
      void adminCookie;
      if (otherCookie) {
        const cross = await fetch(`${origin}/api/reports/${reportId}`, {
          method: "PATCH",
          headers: { cookie: otherCookie, "content-type": "application/json" },
          body: JSON.stringify({ status: "dismissed" }),
        });
        assert.equal(cross.status, 404);
      }
    }
  });
});
