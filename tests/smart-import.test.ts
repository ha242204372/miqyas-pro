import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, describe, it } from "node:test";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "../src/db";
import {
  branchMemberships,
  branches,
  chapters,
  grades,
  importDrafts,
  importJobs,
  institutes,
  questionAnswers,
  questions,
  subjects,
  users,
} from "../src/db/schema";
import { canImportQuestions } from "../src/lib/import-roles";
import { queryQuestions } from "../src/lib/questions";
import { extractImportFile } from "../src/lib/smart-import/extract";
import { resolveReadyOcrProvider } from "../src/lib/smart-import/factory";
import { saveApprovedDrafts } from "../src/lib/smart-import/save";
import { undoImportBatch } from "../src/lib/import-batch";
import { stemHash } from "../src/lib/smart-import/stem-hash";
import { DB_SKIP } from "./db-skip";
import { createLoginUser, removeLoginUser } from "./login-harness";

const marker = "QA smart import";
const fixtureDir = path.join("tests/fixtures/smart-import");
const gold = JSON.parse(readFileSync(path.join(fixtureDir, "gold.json"), "utf8")) as {
  stemEn: string;
  answer: string;
  optionsEn: string[];
}[];

describe("smart import extractors", () => {
  for (const fileName of ["english-mcq.docx", "english-mcq.xlsx", "english-mcq.csv", "english-mcq.pdf"]) {
    it(`reads the ${fileName} gold fixture`, async () => {
      const result = await extractImportFile({
        bytes: readFileSync(path.join(fixtureDir, fileName)),
        fileName,
        mimeType: "application/octet-stream",
        subjectSlug: "english",
        chapterId: "chapter",
        existing: [],
        jobId: "job",
        fileId: "file",
      });
      assert.equal(result.status, "ready");
      assert.equal(result.drafts.length, gold.length);
      for (const [index, expected] of gold.entries()) {
        assert.equal(result.drafts[index]?.stemEn, expected.stemEn);
        assert.deepEqual(result.drafts[index]?.optionsEn, expected.optionsEn);
        assert.equal(result.drafts[index]?.correctOptionIndex, "ABCD".indexOf(expected.answer));
        assert.equal(result.drafts[index]?.bucket, "ready");
      }
    });
  }

  it("OCRs a scanned PDF when Tesseract is present, otherwise keeps the text-layer path", async () => {
    const result = await extractImportFile({
      bytes: readFileSync("tests/fixtures/gap-scanned-image-only.pdf"),
      fileName: "gap-scanned-image-only.pdf",
      mimeType: "application/pdf",
      subjectSlug: "english",
      chapterId: "chapter",
      existing: [],
      jobId: "job",
      fileId: "file",
    });
    const ocr = await resolveReadyOcrProvider();
    if (!ocr) {
      assert.equal(result.status, "no_text_layer");
      assert.match(result.error ?? "", /scanned image/);
      return;
    }
    assert.equal(result.status, "ready");
    assert.ok((result.extractedText ?? "").trim().length > 0 || result.drafts.length > 0);
  });

  it("OCRs an English photo fixture when Tesseract is present", async () => {
    const ocr = await resolveReadyOcrProvider();
    if (!ocr) return;
    const result = await extractImportFile({
      bytes: readFileSync(path.join(fixtureDir, "scan-single-col.jpg")),
      fileName: "scan-single-col.jpg",
      mimeType: "image/jpeg",
      subjectSlug: "physics",
      chapterId: "chapter",
      existing: [],
      jobId: "job",
      fileId: "file",
    });
    assert.equal(result.status, "ready");
    assert.ok(result.drafts.length >= 1);
    assert.match(result.extractedText, /force|Newton|SI unit/i);
  });

  it("rejects Urdu rows with a readable reason", async () => {
    const result = await extractImportFile({
      bytes: Buffer.from("question,A,B,C,D,answer\nاردو سوال,ایک,دو,تین,چار,A\n"),
      fileName: "urdu.csv",
      mimeType: "text/csv",
      subjectSlug: "english",
      chapterId: "chapter",
      existing: [],
      jobId: "job",
      fileId: "file",
    });
    assert.equal(result.drafts[0]?.reviewStatus, "rejected");
    assert.match(result.drafts[0]?.rejectReason ?? "", /English MCQs only/);
  });
});

describe("smart import roles", () => {
  it("blocks students and allows the configured importer roles", () => {
    assert.equal(canImportQuestions("student"), false);
    assert.equal(canImportQuestions("admin"), true);
    assert.equal(canImportQuestions("sub_admin"), true);
    assert.equal(canImportQuestions("teacher"), true);
  });
});

async function catalog() {
  const row = (
    await db
      .select({
        chapterId: chapters.id,
        subjectId: subjects.id,
        curriculumId: grades.curriculumId,
      })
      .from(chapters)
      .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
      .innerJoin(grades, eq(subjects.gradeId, grades.id))
      .limit(1)
  )[0];
  assert.ok(row);
  return row;
}

async function makeInstitute(name: string) {
  const institute = (
    await db
      .insert(institutes)
      .values({
        name,
        city: "Lahore",
        country: "PK",
        subscriptionExpiresAt: new Date("2030-01-01"),
      })
      .returning()
  )[0];
  const user = (
    await db
      .insert(users)
      .values({
        instituteId: institute.id,
        fullName: `${name} teacher`,
        email: `${name.replace(/\s+/g, "-").toLowerCase()}-${Date.now()}@smart-import.test`,
        passwordHash: "x",
        role: "teacher",
      })
      .returning()
  )[0];
  return { institute, user };
}

describe("smart import tenancy", { skip: DB_SKIP }, () => {
  const createdQuestionIds: string[] = [];
  const createdInstituteIds: string[] = [];
  const createdUserIds: string[] = [];
  const createdJobIds: string[] = [];

  after(async () => {
    if (createdQuestionIds.length) {
      await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, createdQuestionIds));
      await db.delete(questions).where(inArray(questions.id, createdQuestionIds));
    }
    if (createdJobIds.length) {
      await db.delete(importJobs).where(inArray(importJobs.id, createdJobIds));
    }
    if (createdUserIds.length) {
      const { importBatches } = await import("../src/db/schema");
      await db.delete(importBatches).where(inArray(importBatches.createdBy, createdUserIds));
    }
    if (createdUserIds.length) {
      await db.delete(branchMemberships).where(inArray(branchMemberships.userId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    if (createdInstituteIds.length) {
      await db.delete(branches).where(inArray(branches.instituteId, createdInstituteIds));
      await db.delete(institutes).where(inArray(institutes.id, createdInstituteIds));
    }
    const leftovers = await db.select({ id: questions.id }).from(questions).where(like(questions.stemEn, `${marker}%`));
    if (leftovers.length) {
      const ids = leftovers.map((row) => row.id);
      await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, ids));
      await db.delete(questions).where(inArray(questions.id, ids));
    }
  });

  it("hides academy B private rows from academy A and does not dedup against them", async () => {
    const ids = await catalog();
    const a = await makeInstitute(`${marker} A`);
    const b = await makeInstitute(`${marker} B`);
    createdInstituteIds.push(a.institute.id, b.institute.id);
    createdUserIds.push(a.user.id, b.user.id);
    const stem = `${marker} private stem`;
    const saved = (
      await db
        .insert(questions)
        .values({
          chapterId: ids.chapterId,
          curriculumId: ids.curriculumId,
          questionTypeId: (await db.select({ id: questions.questionTypeId }).from(questions).limit(1))[0]!.id,
          stemEn: stem,
          optionsEn: ["A", "B", "C", "D"],
          ownerScope: "private",
          instituteId: b.institute.id,
          branchShareMode: "institute",
          normalizedStemHash: stemHash(stem),
        })
        .returning()
    )[0];
    createdQuestionIds.push(saved.id);

    const seenByA = await queryQuestions({
      chapterId: ids.chapterId,
      search: stem,
      viewer: { id: a.user.id, role: "teacher", instituteId: a.institute.id, branchIds: [] },
      limit: 20,
    });
    const seenByB = await queryQuestions({
      chapterId: ids.chapterId,
      search: stem,
      viewer: { id: b.user.id, role: "teacher", instituteId: b.institute.id, branchIds: [] },
      limit: 20,
    });
    assert.equal(seenByA.some((row) => row.id === saved.id), false);
    assert.equal(seenByB.some((row) => row.id === saved.id), true);

    const job = (
      await db
        .insert(importJobs)
        .values({
          instituteId: a.institute.id,
          createdBy: a.user.id,
          subjectId: ids.subjectId,
          chapterId: ids.chapterId,
          status: "ready",
        })
        .returning()
    )[0];
    createdJobIds.push(job.id);
    await db.insert(importDrafts).values({
      jobId: job.id,
      localId: "q-1",
      stemEn: stem,
      optionsEn: ["A", "B", "C", "D"],
      correctOptionIndex: 0,
      bucket: "ready",
      confidence: 100,
      reasons: [],
      reviewStatus: "approved",
    });
    const savedByA = await saveApprovedDrafts({
      jobId: job.id,
      viewer: { id: a.user.id, role: "teacher", instituteId: a.institute.id, branchIds: [] },
      userId: a.user.id,
    });
    assert.equal(savedByA.inserted, 1);
    const copies = await db.select({ id: questions.id, instituteId: questions.instituteId }).from(questions).where(eq(questions.stemEn, stem));
    assert.equal(copies.length, 2);
    createdQuestionIds.push(...copies.map((row) => row.id));
  });

  it("shares a branch-only row with members of that branch", async () => {
    const ids = await catalog();
    const academy = await makeInstitute(`${marker} branch`);
    createdInstituteIds.push(academy.institute.id);
    createdUserIds.push(academy.user.id);
    const branchOne = (await db.insert(branches).values({ instituteId: academy.institute.id, name: "North" }).returning())[0];
    const branchTwo = (await db.insert(branches).values({ instituteId: academy.institute.id, name: "South" }).returning())[0];
    const other = (
      await db
        .insert(users)
        .values({
          instituteId: academy.institute.id,
          fullName: "South teacher",
          email: `south-${Date.now()}@smart-import.test`,
          passwordHash: "x",
          role: "teacher",
        })
        .returning()
    )[0];
    createdUserIds.push(other.id);
    await db.insert(branchMemberships).values([
      { branchId: branchOne.id, userId: academy.user.id },
      { branchId: branchTwo.id, userId: other.id },
    ]);
    const stem = `${marker} branch stem`;
    const saved = (
      await db
        .insert(questions)
        .values({
          chapterId: ids.chapterId,
          curriculumId: ids.curriculumId,
          questionTypeId: (await db.select({ id: questions.questionTypeId }).from(questions).limit(1))[0]!.id,
          stemEn: stem,
          optionsEn: ["A", "B", "C", "D"],
          ownerScope: "private",
          instituteId: academy.institute.id,
          sourceBranchId: branchOne.id,
          branchShareMode: "branch",
          normalizedStemHash: stemHash(stem),
        })
        .returning()
    )[0];
    createdQuestionIds.push(saved.id);

    const north = await queryQuestions({
      chapterId: ids.chapterId,
      search: stem,
      viewer: { id: academy.user.id, role: "teacher", instituteId: academy.institute.id, branchIds: [branchOne.id] },
    });
    const south = await queryQuestions({
      chapterId: ids.chapterId,
      search: stem,
      viewer: { id: other.id, role: "teacher", instituteId: academy.institute.id, branchIds: [branchTwo.id] },
    });
    assert.equal(north.some((row) => row.id === saved.id), true);
    assert.equal(south.some((row) => row.id === saved.id), false);
  });

  it("saves approved drafts once and undoes only that batch", async () => {
    const ids = await catalog();
    const academy = await makeInstitute(`${marker} save`);
    createdInstituteIds.push(academy.institute.id);
    createdUserIds.push(academy.user.id);
    const job = (
      await db
        .insert(importJobs)
        .values({
          instituteId: academy.institute.id,
          createdBy: academy.user.id,
          subjectId: ids.subjectId,
          chapterId: ids.chapterId,
          status: "ready",
        })
        .returning()
    )[0];
    createdJobIds.push(job.id);
    await db.insert(importDrafts).values({
      jobId: job.id,
      localId: "q-1",
      questionNumber: 1,
      stemEn: `${marker} saved stem`,
      optionsEn: ["London", "Paris", "Rome", "Berlin"],
      correctOptionIndex: 1,
      bucket: "ready",
      confidence: 100,
      reasons: [],
      reviewStatus: "approved",
    });
    const viewer = { id: academy.user.id, role: "teacher" as const, instituteId: academy.institute.id, branchIds: [] };
    const first = await saveApprovedDrafts({ jobId: job.id, viewer, userId: academy.user.id });
    assert.equal(first.inserted, 1);
    assert.ok(first.batchId);
    const second = await saveApprovedDrafts({ jobId: job.id, viewer, userId: academy.user.id });
    assert.equal(second.inserted, 0);
    assert.equal(second.idempotent, true);
    const saved = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, `${marker} saved stem`));
    assert.equal(saved.length, 1);
    createdQuestionIds.push(saved[0]!.id);
    const undone = await undoImportBatch(first.batchId!, academy.user.id);
    assert.equal(undone.removed, 1);
    const remaining = await db.select({ id: questions.id }).from(questions).where(eq(questions.stemEn, `${marker} saved stem`));
    assert.equal(remaining.length, 0);
  });
});

describe("smart import student route", () => {
  it("returns 403 for a student when the app origin is set", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping smart import route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.");
      return;
    }
    const account = await createLoginUser("student");
    try {
      const login = await fetch(`${origin}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: account.email, password: account.password }),
      });
      assert.equal(login.status, 200);
      const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
      const denied = await fetch(`${origin}/api/smart-import/jobs`, { headers: { cookie } });
      assert.equal(denied.status, 403);
    } finally {
      await removeLoginUser(account.id, account.email);
    }
  });
});
