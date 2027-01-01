import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { institutes, mockAttempts, mockExams, users } from "../src/db/schema";
import { getBranding } from "../src/lib/branding";
import { DB_SKIP } from "./db-skip";
import { clearLocalLoginLocks, createLoginUser, removeLoginUser } from "./login-harness";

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

describe("mock API auth", { skip: DB_SKIP }, () => {
  const createdUsers: { id: string; email: string }[] = [];
  let otherInstituteId = "";
  let attemptId = "";

  after(async () => {
    if (attemptId) await db.delete(mockAttempts).where(eq(mockAttempts.id, attemptId));
    for (const user of createdUsers) await removeLoginUser(user.id, user.email);
    if (otherInstituteId) {
      await db.delete(users).where(eq(users.instituteId, otherInstituteId));
      await db.delete(institutes).where(eq(institutes.id, otherInstituteId));
    }
  });

  it("falls back to the default Miqyas brand instead of another institute", async () => {
    const other = (
      await db
        .insert(institutes)
        .values({
          name: "Other Academy Brand",
          city: "Karachi",
          country: "Pakistan",
          subscriptionExpiresAt: new Date("2028-01-01T00:00:00.000Z"),
        })
        .returning()
    )[0];
    otherInstituteId = other.id;
    const branding = await getBranding(other.id);
    assert.equal(branding.nameEn, "Miqyas Demo Academy");
    assert.notEqual(branding.nameEn, "Other Academy Brand");
  });

  it("scopes mock lists and attempt reviews", async (t) => {
    if (!origin) {
      t.skip("Skipping mock API auth tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }

    const anonymousList = await fetch(`${origin}/api/mock`);
    assert.equal(anonymousList.status, 401);

    const exam = (await db.select().from(mockExams).where(eq(mockExams.isActive, true)).limit(1))[0];
    assert.ok(exam, "A seeded mock exam is required");

    const owner = await createLoginUser("student");
    const teacher = await createLoginUser("teacher");
    createdUsers.push(owner, teacher);

    const otherInstitute = otherInstituteId
      ? { id: otherInstituteId }
      : (
          await db
            .insert(institutes)
            .values({
              name: "Other Academy Brand",
              city: "Karachi",
              country: "Pakistan",
              subscriptionExpiresAt: new Date("2028-01-01T00:00:00.000Z"),
            })
            .returning()
        )[0];
    otherInstituteId = otherInstitute.id;
    const outsider = (
      await db
        .insert(users)
        .values({
          instituteId: otherInstitute.id,
          fullName: "Other Student",
          email: `qa-login-outsider-${Date.now()}@miqyas.local`,
          passwordHash: (await db.select().from(users).where(eq(users.id, owner.id)).limit(1))[0].passwordHash,
          role: "student",
        })
        .returning()
    )[0];
    createdUsers.push({ id: outsider.id, email: outsider.email });

    const attempt = (
      await db
        .insert(mockAttempts)
        .values({
          mockExamId: exam.id,
          studentName: "Owner Student",
          studentEmail: owner.email,
          submittedAt: new Date(),
          score: 1,
          totalMarks: 1,
        })
        .returning()
    )[0];
    attemptId = attempt.id;

    const anonymousReview = await fetch(`${origin}/api/mock/attempts/${attempt.id}`);
    assert.equal(anonymousReview.status, 404);

    const outsiderCookie = await loginCookie(outsider.email, "MiqyasPro-Test-2026");
    const outsiderReview = await fetch(`${origin}/api/mock/attempts/${attempt.id}`, { headers: { cookie: outsiderCookie } });
    assert.equal(outsiderReview.status, 404);
    const outsiderList = await fetch(`${origin}/api/mock`, { headers: { cookie: outsiderCookie } });
    assert.equal(outsiderList.status, 200);
    const outsiderBody = await outsiderList.json();
    assert.equal(
      (outsiderBody.exams as { id: string }[]).some((row) => row.id === exam.id),
      false,
    );

    const ownerCookie = await loginCookie(owner.email, owner.password);
    const ownerList = await fetch(`${origin}/api/mock`, { headers: { cookie: ownerCookie } });
    assert.equal(ownerList.status, 200);
    const ownerBody = await ownerList.json();
    const ownerExam = (ownerBody.exams as { id: string; accessCode?: string }[]).find((row) => row.id === exam.id);
    assert.ok(ownerExam);
    assert.equal(ownerExam.accessCode, undefined);
    const ownerReview = await fetch(`${origin}/api/mock/attempts/${attempt.id}`, { headers: { cookie: ownerCookie } });
    assert.equal(ownerReview.status, 200);

    const teacherCookie = await loginCookie(teacher.email, teacher.password);
    const teacherList = await fetch(`${origin}/api/mock`, { headers: { cookie: teacherCookie } });
    const teacherBody = await teacherList.json();
    const teacherExam = (teacherBody.exams as { id: string; accessCode?: string }[]).find((row) => row.id === exam.id);
    assert.ok(teacherExam?.accessCode);
    const teacherReview = await fetch(`${origin}/api/mock/attempts/${attempt.id}`, { headers: { cookie: teacherCookie } });
    assert.equal(teacherReview.status, 200);

    const start = await fetch(`${origin}/api/mock/${exam.id}/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ studentName: "Public Student", accessCode: exam.accessCode }),
    });
    const started = await start.json();
    assert.equal(start.status, 201, JSON.stringify(started));
    if (started.attempt?.id) await db.delete(mockAttempts).where(eq(mockAttempts.id, started.attempt.id));
  });
});
