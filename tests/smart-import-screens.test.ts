import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, describe, it } from "node:test";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/db";
import { chapters, importBatches, importDrafts, importJobs, questionAnswers, questions, subjects } from "../src/db/schema";
import { DB_SKIP } from "./db-skip";
import { resolveReadyOcrProvider } from "../src/lib/smart-import/factory";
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

async function catalogIds() {
  const row = (
    await db
      .select({ chapterId: chapters.id, subjectId: subjects.id })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .limit(1)
  )[0];
  assert.ok(row);
  return row;
}

async function waitForJob(cookie: string, jobId: string) {
  for (let i = 0; i < 120; i += 1) {
    const res = await fetch(`${origin}/api/smart-import/jobs/${jobId}`, { headers: { cookie } });
    const data = await res.json();
    assert.equal(res.status, 200, JSON.stringify(data));
    if (data.job.status !== "queued" && data.job.status !== "running") return data;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Import job did not finish.");
}

describe("smart import screen routes", { skip: DB_SKIP }, () => {
  const createdUsers: { id: string; email: string }[] = [];
  const createdJobs: string[] = [];
  const createdQuestions: string[] = [];
  const createdBatches: string[] = [];

  after(async () => {
    if (createdQuestions.length) {
      await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, createdQuestions));
      await db.delete(questions).where(inArray(questions.id, createdQuestions));
    }
    if (createdBatches.length) await db.delete(importBatches).where(inArray(importBatches.id, createdBatches));
    if (createdJobs.length) await db.delete(importJobs).where(inArray(importJobs.id, createdJobs));
    for (const user of createdUsers) await removeLoginUser(user.id, user.email);
  });

  it("blocks students and unsigned visitors from smart import routes", async (t) => {
    if (!origin) {
      t.skip("Skipping smart import route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const anonymous = await fetch(`${origin}/api/smart-import/jobs`);
    assert.equal(anonymous.status, 401);
    const student = await createLoginUser("student");
    createdUsers.push(student);
    const cookie = await loginCookie(student.email, student.password);
    const denied = await fetch(`${origin}/api/smart-import/jobs`, { headers: { cookie } });
    assert.equal(denied.status, 403);
    const history = await fetch(`${origin}/api/smart-import/history`, { headers: { cookie } });
    assert.equal(history.status, 403);
  });

  it("approves, saves only approved rows, lists history, and undoes the batch", async (t) => {
    if (!origin) {
      t.skip("Skipping smart import route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const teacher = await createLoginUser("teacher");
    createdUsers.push(teacher);
    const cookie = await loginCookie(teacher.email, teacher.password);
    const ids = await catalogIds();
    const stamp = Date.now();
    const csv = `question,A,B,C,D,answer\nQA smart import screen ${stamp} first?,Alpha,Beta,Gamma,Delta,B\nQA smart import screen ${stamp} second?,One,Two,Three,Four,C\n`;
    const form = new FormData();
    form.set("subjectId", ids.subjectId);
    form.set("chapterId", ids.chapterId);
    form.append("files", new File([csv], "qa-smart-import-screen.csv", { type: "text/csv" }));
    const created = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie }, body: form });
    const createdJson = await created.json();
    assert.equal(created.status, 201, JSON.stringify(createdJson));
    createdJobs.push(createdJson.job.id);

    const finished = await waitForJob(cookie, createdJson.job.id);
    assert.equal(finished.job.status, "ready");
    assert.ok((finished.pages ?? []).length >= 1);

    const draftsRes = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/drafts`, { headers: { cookie } });
    const draftsJson = await draftsRes.json();
    assert.equal(draftsRes.status, 200);
    assert.ok(draftsJson.drafts.length >= 2);
    const [first, second] = draftsJson.drafts as { id: string; stemEn: string }[];

    const beforeSave = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, first.stemEn));
    const approve = await fetch(`${origin}/api/smart-import/drafts/${first.id}`, {
      method: "PATCH",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ reviewStatus: "approved", bucket: "ready" }),
    });
    assert.equal(approve.status, 200, await approve.text());

    const pending = await db.select().from(importDrafts).where(eq(importDrafts.id, second.id));
    assert.equal(pending[0]?.reviewStatus, "pending");

    const saved = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/save`, { method: "POST", headers: { cookie } });
    const savedJson = await saved.json();
    assert.equal(saved.status, 200, JSON.stringify(savedJson));
    assert.equal(savedJson.inserted, 1);
    if (savedJson.batchId) createdBatches.push(savedJson.batchId);

    const afterSave = await db.select({ id: questions.id, ownerScope: questions.ownerScope }).from(questions).where(eq(questions.stemEn, first.stemEn));
    const inserted = afterSave.filter((row) => !beforeSave.some((prev) => prev.id === row.id));
    assert.equal(inserted.length, 1);
    assert.equal(inserted[0]?.ownerScope, "private");
    createdQuestions.push(...inserted.map((row) => row.id));

    const leftover = await db.select().from(questions).where(eq(questions.stemEn, second.stemEn));
    assert.equal(leftover.length, 0);

    const history = await fetch(`${origin}/api/smart-import/history`, { headers: { cookie } });
    const historyJson = await history.json();
    assert.equal(history.status, 200);
    assert.ok(historyJson.batches.some((batch: { id: string; inserted: number }) => batch.id === savedJson.batchId && batch.inserted === 1));

    const undo = await fetch(`${origin}/api/smart-import/history/${savedJson.batchId}/undo`, { method: "POST", headers: { cookie } });
    assert.equal(undo.status, 200, await undo.text());
    const gone = await db.select({ id: questions.id }).from(questions).where(eq(questions.id, inserted[0]!.id));
    assert.equal(gone.length, 0);
  });

  it("OCRs a scanned PDF when Tesseract is present, otherwise keeps no_text_layer", async (t) => {
    if (!origin) {
      t.skip("Skipping smart import route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const admin = await createLoginUser("admin");
    createdUsers.push(admin);
    const cookie = await loginCookie(admin.email, admin.password);
    const ids = await catalogIds();
    const form = new FormData();
    form.set("subjectId", ids.subjectId);
    form.set("chapterId", ids.chapterId);
    form.append("files", new File([readFileSync("tests/fixtures/gap-scanned-image-only.pdf")], "gap-scanned-image-only.pdf", { type: "application/pdf" }));
    const created = await fetch(`${origin}/api/smart-import/jobs`, { method: "POST", headers: { cookie }, body: form });
    const createdJson = await created.json();
    assert.equal(created.status, 201, JSON.stringify(createdJson));
    createdJobs.push(createdJson.job.id);
    const finished = await waitForJob(cookie, createdJson.job.id);
    const draftsRes = await fetch(`${origin}/api/smart-import/jobs/${createdJson.job.id}/drafts`, { headers: { cookie } });
    const draftsJson = await draftsRes.json();
    const ocr = await resolveReadyOcrProvider();
    if (!ocr) {
      assert.equal(finished.files[0]?.status, "no_text_layer");
      assert.equal(draftsJson.drafts.length, 0);
      return;
    }
    assert.equal(finished.files[0]?.status, "ready");
    assert.ok(String(finished.files[0]?.extractedText ?? "").trim().length > 0 || draftsJson.drafts.length > 0);
  });
});
