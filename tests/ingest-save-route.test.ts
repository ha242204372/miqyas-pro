import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { contentGateReasons } from "../src/lib/ingest/content-validate";
import { db } from "../src/db";
import { chapters, grades, questionAnswers, questions, subjects } from "../src/db/schema";
import { eq, inArray, like, or } from "drizzle-orm";
import { DB_SKIP } from "./db-skip";

const base = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";
const marker = "QA urdu save route";
let routeSkip = base
  ? ""
  : "Skipping save-batch route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.";

async function loginCookie() {
  const res = await fetch(`${base}/api/auth/demo`, { method: "POST" });
  assert.equal(res.status, 200);
  const cookie = res.headers.get("set-cookie") ?? "";
  assert.match(cookie, /miqyas_session=/);
  return cookie.split(";")[0] ?? "";
}

async function catalogIds() {
    const chapter = (
      await db
        .select({
          chapterId: chapters.id,
          subjectId: subjects.id,
          gradeId: grades.id,
          curriculumId: grades.curriculumId,
        })
        .from(chapters)
        .innerJoin(subjects, eq(chapters.subjectId, subjects.id))
        .innerJoin(grades, eq(subjects.gradeId, grades.id))
        .limit(1)
    )[0];
    assert.ok(chapter);
    return chapter;
}

function urduRow(localId: string, stemUr: string) {
  return {
    localId,
    stemEn: "   ",
    stemUr,
    optionsEn: ["", "  ", "\u200b", ""],
    optionsUr: ["ایک", "دو", "تین", "چار"],
    correctOptionIndex: 1,
    difficulty: "medium",
    marks: 1,
    smartSyllabus: "ptb-alp-2026",
    duplicateAction: "skip",
    needsReview: false,
    reviewReasons: [],
  };
}

async function save(cookie: string, ids: Awaited<ReturnType<typeof catalogIds>>, rows: unknown[]) {
  const res = await fetch(`${base}/api/ingest/pdf-mcq/save-batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: JSON.stringify({
      curriculumId: ids.curriculumId,
      gradeId: ids.gradeId,
      subjectId: ids.subjectId,
      boardTag: "PTB",
      files: [{ fileName: "urdu-save.pdf", chapterId: ids.chapterId, rows }],
    }),
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function cleanup() {
  const saved = await db
    .select({ id: questions.id })
    .from(questions)
    .where(or(like(questions.stemUr, `${marker}%`), like(questions.stemEn, `${marker}%`)));
  const ids = saved.map((row) => row.id);
  if (!ids.length) return;
  await db.delete(questionAnswers).where(inArray(questionAnswers.questionId, ids));
  await db.delete(questions).where(inArray(questions.id, ids));
}

describe("shared content validator", () => {
  it("accepts Urdu-only, English-only, and bilingual rows and treats whitespace English as empty", () => {
    assert.deepEqual(
      contentGateReasons({
        stemEn: "  ",
        stemUr: "اردو سوال",
        optionsEn: ["", " ", "", ""],
        optionsUr: ["ایک", "دو", "تین", "چار"],
        correctOptionIndex: 0,
      }),
      [],
    );
    assert.deepEqual(
      contentGateReasons({
        stemEn: "English stem",
        stemUr: "",
        optionsEn: ["A1", "B1", "C1", "D1"],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: 2,
      }),
      [],
    );
    assert.deepEqual(
      contentGateReasons({
        stemEn: "English stem",
        stemUr: "اردو سوال",
        optionsEn: ["A1", "B1", "C1", "D1"],
        optionsUr: ["ایک", "دو", "تین", "چار"],
        correctOptionIndex: 3,
      }),
      [],
    );
    assert.ok(
      contentGateReasons({
        stemEn: "English stem",
        stemUr: "",
        optionsEn: ["", "", "", ""],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: 0,
      }).length > 0,
    );
  });
});

async function miqyasOriginReady() {
  if (!base) return routeSkip;
  try {
    const cookie = await loginCookie();
    const res = await fetch(`${base}/api/branding`, { headers: { cookie } });
    if (res.status !== 200) {
      return `Skipping save-batch route tests: ${base}/api/branding returned ${res.status}, not a Miqyas app.`;
    }
    const data = (await res.json()) as { branding?: { nameEn?: unknown; watermarkOpacity?: unknown; headerStyle?: unknown } };
    const branding = data.branding;
    if (!branding || typeof branding.nameEn !== "string" || typeof branding.watermarkOpacity !== "number" || typeof branding.headerStyle !== "string") {
      return `Skipping save-batch route tests: ${base}/api/branding did not return the Miqyas branding shape.`;
    }
    return "";
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `Skipping save-batch route tests: ${base} is not a reachable Miqyas app (${message}).`;
  }
}

describe("save-batch route handler", () => {
  before(async () => {
    if (DB_SKIP) {
      routeSkip = DB_SKIP;
      return;
    }
    routeSkip = await miqyasOriginReady();
  });

  after(async () => {
    if (!routeSkip) await cleanup();
  });

  it("saves Urdu-only rows with blank English fields and a re-save inserts 0", async (t) => {
    if (routeSkip) {
      t.skip(routeSkip);
      return;
    }
    await cleanup();
    const cookie = await loginCookie();
    const ids = await catalogIds();
    const beforeQ = (await db.select({ id: questions.id }).from(questions)).length;
    const beforeA = (await db.select({ id: questionAnswers.id }).from(questionAnswers)).length;
    const rows = [
      urduRow("ur-1", `${marker} one`),
      urduRow("ur-2", `${marker} two`),
      urduRow("ur-3", `${marker} three`),
    ];
    const first = await save(cookie, ids, rows);
    assert.equal(first.status, 200, JSON.stringify(first.data));
    assert.equal(first.data.total.inserted, 3);
    const afterQ = (await db.select({ id: questions.id }).from(questions)).length;
    const afterA = (await db.select({ id: questionAnswers.id }).from(questionAnswers)).length;
    assert.equal(afterQ, beforeQ + 3);
    assert.equal(afterA, beforeA + 3);
    const savedUrdu = await db
      .select({ optionsEn: questions.optionsEn, stemEn: questions.stemEn, stemUr: questions.stemUr })
      .from(questions)
      .where(like(questions.stemUr, `${marker}%`));
    assert.equal(savedUrdu.length, 3);
    for (const row of savedUrdu) {
      assert.equal(row.optionsEn, null);
      assert.equal(row.stemEn, row.stemUr);
    }

    const second = await save(cookie, ids, rows);
    assert.equal(second.status, 200, JSON.stringify(second.data));
    assert.equal(second.data.total.inserted, 0);
    assert.equal((await db.select({ id: questions.id }).from(questions)).length, beforeQ + 3);
  });

  it("saves English-only and bilingual rows through the save route", async (t) => {
    if (routeSkip) {
      t.skip(routeSkip);
      return;
    }
    const cookie = await loginCookie();
    const ids = await catalogIds();
    const english = await save(cookie, ids, [
      {
        localId: "en-1",
        stemEn: `${marker} english only`,
        stemUr: "",
        optionsEn: ["alpha", "beta", "gamma", "delta"],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: 0,
        difficulty: "medium",
        marks: 1,
        smartSyllabus: "ptb-alp-2026",
      },
    ]);
    assert.equal(english.status, 200, JSON.stringify(english.data));
    assert.equal(english.data.total.inserted, 1);

    const bilingual = await save(cookie, ids, [
      {
        localId: "bi-1",
        stemEn: `${marker} bilingual`,
        stemUr: `${marker} bilingual ur`,
        optionsEn: ["one", "two", "three", "four"],
        optionsUr: ["ایک", "دو", "تین", "چار"],
        correctOptionIndex: 1,
        difficulty: "medium",
        marks: 1,
        smartSyllabus: "ptb-alp-2026",
      },
    ]);
    assert.equal(bilingual.status, 200, JSON.stringify(bilingual.data));
    assert.equal(bilingual.data.total.inserted, 1);
  });

  it("keeps a valid row saved when another row fails validation", async (t) => {
    if (routeSkip) {
      t.skip(routeSkip);
      return;
    }
    const cookie = await loginCookie();
    const ids = await catalogIds();
    const mixed = await save(cookie, ids, [
      urduRow("ur-ok", `${marker} partial ok`),
      {
        localId: "bad-1",
        stemEn: "",
        stemUr: "",
        optionsEn: ["", "", "", ""],
        optionsUr: ["", "", "", ""],
        correctOptionIndex: null,
        smartSyllabus: "ptb-alp-2026",
      },
    ]);
    assert.equal(mixed.status, 200, JSON.stringify(mixed.data));
    assert.equal(mixed.data.total.inserted, 1);
    assert.equal(mixed.data.needAttention, 1);
    assert.equal(mixed.data.rowErrors[0]?.localId, "bad-1");
  });
});
