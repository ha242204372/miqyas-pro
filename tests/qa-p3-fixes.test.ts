import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { chapters, importBatches, importFiles, importJobs, subjects, users } from "../src/db/schema";
import { loadDashboardData } from "../src/lib/dashboard-data";
import { isUuid, rejectBadUuid } from "../src/lib/http";
import { extractImportFile } from "../src/lib/smart-import/extract";
import { resolveReadyOcrProvider } from "../src/lib/smart-import/factory";
import { SMART_IMPORT_MAX_REQUEST_BYTES } from "../src/lib/smart-import/limits";
import { DB_SKIP } from "./db-skip";
import { clearLocalLoginLocks, createLoginUser, removeLoginUser } from "./login-harness";

const origin = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";

describe("uuid path params", () => {
  it("rejects malformed ids before they reach the database", () => {
    assert.equal(isUuid("not-a-uuid"), false);
    assert.equal(isUuid("6f035332-73f4-4d22-8c9b-715c412efa53"), true);
    const rejected = rejectBadUuid("not-a-uuid");
    assert.ok(rejected);
    assert.equal(rejected?.status, 404);
  });
});

describe("smart import upload errors", () => {
  it("returns a human error for a corrupt DOCX", async () => {
    const result = await extractImportFile({
      bytes: Buffer.from("not a docx"),
      fileName: "bad.docx",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      subjectSlug: "english",
      chapterId: "chapter",
      existing: [],
      jobId: "job",
      fileId: "file",
    });
    assert.equal(result.status, "failed");
    assert.match(result.error ?? "", /Word file could not be read/);
    assert.doesNotMatch(result.error ?? "", /central directory|jszip/i);
  });

  it("does not call a PNG a scanned PDF", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const result = await extractImportFile({
      bytes: png,
      fileName: "photo.png",
      mimeType: "image/png",
      subjectSlug: "english",
      chapterId: "chapter",
      existing: [],
      jobId: "job",
      fileId: "file",
    });
    const ocr = await resolveReadyOcrProvider();
    if (!ocr) {
      assert.equal(result.status, "no_text_layer");
      assert.match(result.error ?? "", /image can't be read/i);
    } else {
      assert.ok(result.status === "ready" || result.status === "no_text_layer");
    }
    assert.doesNotMatch(result.error ?? "", /PDF is a scanned image/);
  });

  it("caps a smart-import request at 210 MB", () => {
    assert.equal(SMART_IMPORT_MAX_REQUEST_BYTES, 210 * 1024 * 1024);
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

describe("qa p3 routes", { skip: DB_SKIP }, () => {
  const createdUsers: { id: string; email: string }[] = [];
  const createdJobs: string[] = [];
  const createdBatches: string[] = [];

  after(async () => {
    for (const id of createdBatches) await db.delete(importBatches).where(eq(importBatches.id, id));
    for (const id of createdJobs) await db.delete(importJobs).where(eq(importJobs.id, id));
    for (const user of createdUsers) await removeLoginUser(user.id, user.email);
  });

  it("returns 404 for malformed uuid path params", async (t) => {
    if (!origin) {
      t.skip("Skipping QA route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const teacher = await createLoginUser("teacher");
    createdUsers.push(teacher);
    const cookie = await loginCookie(teacher.email, teacher.password);
    for (const path of [
      "/api/mock/attempts/not-a-uuid",
      "/api/smart-import/jobs/not-a-uuid",
      "/api/papers/not-a-uuid",
      "/api/mock/not-a-uuid",
    ]) {
      const res = await fetch(`${origin}${path}`, { headers: { cookie } });
      assert.equal(res.status, 404, path);
    }
    const undo = await fetch(`${origin}/api/smart-import/history/not-a-uuid/undo`, { method: "POST", headers: { cookie } });
    assert.equal(undo.status, 404);
  });

  it("shows the uploaded filename on the dashboard", async () => {
    const admin = (await db.select().from(users).where(eq(users.email, "admin@miqyas.local")).limit(1))[0];
    assert.ok(admin);
    const catalog = (
      await db
        .select({ chapterId: chapters.id, subjectId: subjects.id })
        .from(chapters)
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .limit(1)
    )[0];
    assert.ok(catalog);
    const job = (
      await db
        .insert(importJobs)
        .values({
          instituteId: admin.instituteId,
          createdBy: admin.id,
          subjectId: catalog.subjectId,
          chapterId: catalog.chapterId,
          status: "saved",
        })
        .returning()
    )[0];
    createdJobs.push(job.id);
    await db.insert(importFiles).values({
      jobId: job.id,
      fileName: "biology-ch2.pdf",
      mimeType: "application/pdf",
      byteSize: 12,
      storageKey: `${job.id}/biology-ch2.pdf`,
      sha256: "abc",
    });
    const batch = (
      await db
        .insert(importBatches)
        .values({
          fileName: `smart-import-${job.id}`,
          subjectId: catalog.subjectId,
          chapterId: catalog.chapterId,
          kind: "mcq",
          rowCount: 2,
          createdBy: admin.id,
          jobId: job.id,
          instituteId: admin.instituteId,
          ownerScope: "private",
        })
        .returning()
    )[0];
    createdBatches.push(batch.id);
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
    const row = data.recentImports.find((item) => item.id === batch.id);
    assert.equal(row?.fileName, "biology-ch2.pdf");
  });

  it("rejects unsupported types, oversized requests, and failed Word files", async (t) => {
    if (!origin) {
      t.skip("Skipping QA route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const teacher = await createLoginUser("teacher");
    createdUsers.push(teacher);
    const cookie = await loginCookie(teacher.email, teacher.password);
    const catalog = (
      await db
        .select({ chapterId: chapters.id, subjectId: subjects.id })
        .from(chapters)
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .limit(1)
    )[0];
    assert.ok(catalog);

    const badType = new FormData();
    badType.set("subjectId", catalog.subjectId);
    badType.set("chapterId", catalog.chapterId);
    badType.append("files", new File(["hello"], "notes.txt", { type: "text/plain" }));
    const rejected = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie }, body: badType });
    const rejectedJson = await rejected.json();
    assert.equal(rejected.status, 400);
    assert.match(rejectedJson.error, /PDF, DOCX, XLSX, CSV, JPG, PNG, or WebP/);

    const oversizedFile = new FormData();
    oversizedFile.set("subjectId", catalog.subjectId);
    oversizedFile.set("chapterId", catalog.chapterId);
    oversizedFile.append("files", new File([new Uint8Array(21 * 1024 * 1024)], "huge.pdf", { type: "application/pdf" }));
    const huge = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie }, body: oversizedFile });
    const hugeJson = await huge.json();
    assert.equal(huge.status, 400);
    assert.match(hugeJson.error, /too large/);

    const docx = new FormData();
    docx.set("subjectId", catalog.subjectId);
    docx.set("chapterId", catalog.chapterId);
    docx.append("files", new File(["not a docx"], "bad.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
    const created = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie }, body: docx });
    const createdJson = await created.json();
    assert.equal(created.status, 201, JSON.stringify(createdJson));
    createdJobs.push(createdJson.job.id);
    let status = "";
    let message = "";
    for (let i = 0; i < 40; i += 1) {
      const res = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}`, { headers: { cookie } });
      const data = await res.json();
      status = data.job.status;
      message = data.files[0]?.error ?? data.job.error ?? "";
      if (status !== "queued" && status !== "running") break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.equal(status, "failed");
    assert.match(message, /Word file could not be read/);
    assert.doesNotMatch(message, /central directory|jszip/i);
  });
});
