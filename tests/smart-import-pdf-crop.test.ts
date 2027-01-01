import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import { chapters, importDrafts, importJobs, institutes, subjects, users } from "../src/db/schema";
import { getObjectStore } from "../src/lib/smart-import/object-store";
import { locateQuestionBBox, rasterizePdfPages } from "../src/lib/smart-import/raster";
import { hashPassword } from "../src/lib/auth";
import { DB_SKIP } from "./db-skip";
import { clearLocalLoginLocks, createLoginUser, removeLoginUser } from "./login-harness";

const origin = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";
const fixture = "tests/fixtures/smart-import/english-mcq.pdf";

describe("smart import PDF page crops", () => {
  it("renders the fixture page and keeps each question box inside the page", () => {
    const pages = rasterizePdfPages(readFileSync(fixture));
    assert.equal(pages.length, 1);
    const page = pages[0]!;
    assert.equal(page.png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.ok(page.imageWidth > 0 && page.imageHeight > 0);
    const first = locateQuestionBBox("What is the capital of France?", ["London", "Paris", "Rome", "Berlin"], page.words, page.width, page.height);
    const second = locateQuestionBBox("Which gas do plants absorb from the air?", ["Oxygen", "Nitrogen", "Carbon dioxide", "Hydrogen"], page.words, page.width, page.height);
    assert.ok(first);
    assert.ok(second);
    for (const bbox of [first, second]) {
      assert.ok(bbox[0] >= 0 && bbox[1] >= 0);
      assert.ok(bbox[2] <= page.width && bbox[3] <= page.height);
      assert.ok(bbox[2] > bbox[0] && bbox[3] > bbox[1]);
    }
    assert.ok(second[1] > first[1]);
  });
});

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

describe("smart import PDF page image route", { skip: DB_SKIP }, () => {
  const createdUsers: { id: string; email: string }[] = [];
  const createdJobs: string[] = [];
  let otherInstituteId = "";
  let otherUserId = "";
  let otherEmail = "";

  after(async () => {
    if (createdJobs.length) await db.delete(importJobs).where(inArray(importJobs.id, createdJobs));
    for (const user of createdUsers) await removeLoginUser(user.id, user.email);
    if (otherUserId) await removeLoginUser(otherUserId, otherEmail);
    if (otherInstituteId) {
      await db.delete(users).where(eq(users.instituteId, otherInstituteId));
      await db.delete(institutes).where(eq(institutes.id, otherInstituteId));
    }
  });

  it("stores the page image, scopes it to the institute, and blocks students", async (t) => {
    if (!origin) {
      t.skip("Skipping PDF crop route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const teacher = await createLoginUser("teacher");
    const student = await createLoginUser("student");
    createdUsers.push(teacher, student);
    const teacherCookie = await loginCookie(teacher.email, teacher.password);
    const studentCookie = await loginCookie(student.email, student.password);
    const catalog = (
      await db
        .select({ chapterId: chapters.id, subjectId: subjects.id })
        .from(chapters)
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .limit(1)
    )[0];
    assert.ok(catalog);

    const form = new FormData();
    form.set("subjectId", catalog.subjectId);
    form.set("chapterId", catalog.chapterId);
    form.append("files", new File([readFileSync(fixture)], "english-mcq.pdf", { type: "application/pdf" }));
    const created = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie: teacherCookie }, body: form });
    const createdJson = await created.json();
    assert.equal(created.status, 201, JSON.stringify(createdJson));
    createdJobs.push(createdJson.job.id);

    let pages: { id: string; imageStorageKey: string | null; pageWidth: number | null; pageHeight: number | null }[] = [];
    for (let i = 0; i < 40; i += 1) {
      const res = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}`, { headers: { cookie: teacherCookie } });
      const data = await res.json();
      if (data.job.status !== "queued" && data.job.status !== "running") {
        pages = data.pages ?? [];
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok(pages[0]?.imageStorageKey);
    const stored = await getObjectStore().get(pages[0]!.imageStorageKey!);
    assert.equal(stored.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");

    const drafts = await db.select().from(importDrafts).where(eq(importDrafts.jobId, createdJson.job.id));
    const bbox = (drafts[0]?.source as { bbox?: number[] | null }).bbox;
    assert.ok(bbox && bbox.length === 4);
    assert.ok(bbox[0]! >= 0 && bbox[1]! >= 0);
    assert.ok(bbox[2]! <= (pages[0]!.pageWidth ?? 0) && bbox[3]! <= (pages[0]!.pageHeight ?? 0));

    const image = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/pages/${pages[0]!.id}/image`, {
      headers: { cookie: teacherCookie },
    });
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");

    const deniedStudent = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/pages/${pages[0]!.id}/image`, {
      headers: { cookie: studentCookie },
    });
    assert.equal(deniedStudent.status, 403);

    const other = (
      await db
        .insert(institutes)
        .values({ name: "Other crop academy", city: "Karachi", country: "PK", subscriptionExpiresAt: new Date("2030-01-01") })
        .returning()
    )[0];
    otherInstituteId = other.id;
    const otherUser = (
      await db
        .insert(users)
        .values({
          instituteId: other.id,
          fullName: "Other teacher",
          email: `other-crop-${Date.now()}@smart-import.test`,
          passwordHash: await hashPassword("MiqyasPro-Test-2026"),
          role: "teacher",
        })
        .returning()
    )[0];
    otherUserId = otherUser.id;
    otherEmail = otherUser.email;
    const otherCookie = await loginCookie(otherUser.email, "MiqyasPro-Test-2026");
    const deniedOther = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/pages/${pages[0]!.id}/image`, {
      headers: { cookie: otherCookie },
    });
    assert.equal(deniedOther.status, 404);
  });
});
