import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";
import { buildEsheetHref, parseEsheetQuery } from "../src/lib/esheet-query";
import { LANDING_PRICING } from "../src/lib/landing-content";
import { LOGO_MAX_BYTES, validateLogoDataUrl } from "../src/lib/logo-data";
import { mockSharePath, prefillAccessCode, scoreMcqAttempt, validateMockEntry } from "../src/lib/mock-entry";
import { quotaDecision, remainingFreePapers, shouldApplyFreeWatermark } from "../src/lib/plans";

const PNG_1X1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

describe("School logo validation", () => {
  it("accepts a small PNG data URL and rejects other types or oversized files", () => {
    const ok = validateLogoDataUrl(PNG_1X1);
    assert.equal(ok.ok, true);
    if (ok.ok) assert.equal(ok.mime, "png");

    const svg = validateLogoDataUrl("data:image/svg+xml;base64,PHN2Zy8+");
    assert.equal(svg.ok, false);

    const empty = validateLogoDataUrl("");
    assert.equal(empty.ok, true);

    const huge = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(LOGO_MAX_BYTES)]).toString("base64")}`;
    const oversized = validateLogoDataUrl(huge);
    assert.equal(oversized.ok, false);
  });
});

describe("Mock access-code entry and scoring", () => {
  it("requires access code and full name, keeps roll and email optional, and prefills ?code=", () => {
    assert.equal(prefillAccessCode("?code=mq-ab12cd"), "MQ-AB12CD");
    const missingName = validateMockEntry({ studentName: "  ", accessCode: "MQ-AB12CD", expectedCode: "MQ-AB12CD" });
    assert.equal(missingName.ok, false);
    const missingCode = validateMockEntry({ studentName: "Ayesha Khan", accessCode: "", expectedCode: "MQ-AB12CD" });
    assert.equal(missingCode.ok, false);
    const wrong = validateMockEntry({ studentName: "Ayesha Khan", accessCode: "NOPE", expectedCode: "MQ-AB12CD" });
    assert.equal(wrong.ok, false);
    const ok = validateMockEntry({
      studentName: "Ayesha Khan",
      accessCode: "mq-ab12cd",
      expectedCode: "MQ-AB12CD",
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.studentEmail, null);
      assert.equal(ok.studentRoll, null);
    }
    const withOptional = validateMockEntry({
      studentName: "Ayesha Khan",
      studentEmail: "ayesha@example.com",
      studentRoll: "19",
      accessCode: "MQ-AB12CD",
      expectedCode: "MQ-AB12CD",
    });
    assert.equal(withOptional.ok, true);
    assert.equal(mockSharePath("exam-1", "mq-ab12cd"), "/mock/exam-1?code=MQ-AB12CD");
  });

  it("scores submitted MCQ answers instantly", () => {
    const result = scoreMcqAttempt(
      [
        { questionId: "q1", marks: 1, correctOptionIndex: 2 },
        { questionId: "q2", marks: 1, correctOptionIndex: 0 },
        { questionId: "q3", marks: 2, correctOptionIndex: 1 },
      ],
      { q1: 2, q2: 3, q3: 1 },
    );
    assert.equal(result.score, 3);
    assert.equal(result.totalMarks, 4);
    assert.equal(result.percentage, 75);
    assert.equal(result.review[1]?.isCorrect, false);
  });
});

describe("E-sheet query parsing", () => {
  it("prefills MCQ, short, long, subject, class, and title from query params", () => {
    const parsed = parseEsheetQuery("mcq=12&short=9&long=3&subject=Biology&class=9th%20Class&title=Chapter%202%20Test");
    assert.equal(parsed.mcqCount, 12);
    assert.equal(parsed.shortCount, 9);
    assert.equal(parsed.longCount, 3);
    assert.equal(parsed.q2Parts, 9);
    assert.equal(parsed.subject, "Biology");
    assert.equal(parsed.klass, "9th");
    assert.equal(parsed.title, "Chapter 2 Test");
    assert.equal(
      buildEsheetHref({ mcq: 12, short: 9, long: 3, subject: "Biology", klass: "Class 9", title: "Chapter 2 Test" }),
      "/e-sheet?mcq=12&short=9&long=3&subject=Biology&class=Class+9&title=Chapter+2+Test",
    );
  });
});

describe("Free quota counter and watermark decision", () => {
  it("limits logged-out visitors, reprints the same paper, and skips paid signed-in users", () => {
    assert.equal(remainingFreePapers(0, 2), 2);
    assert.equal(remainingFreePapers(2, 2), 0);
    assert.equal(shouldApplyFreeWatermark({ signedIn: false, paidPlan: false }), true);
    assert.equal(shouldApplyFreeWatermark({ signedIn: true, paidPlan: true }), false);

    const first = quotaDecision({ signedIn: false, paidPlan: false, used: 0, paperAlreadyCounted: false, limit: 2 });
    assert.deepEqual(first, { allowed: true, remaining: 1, watermark: true, consume: true });

    const reprint = quotaDecision({ signedIn: false, paidPlan: false, used: 1, paperAlreadyCounted: true, limit: 2 });
    assert.equal(reprint.allowed, true);
    assert.equal(reprint.consume, false);

    const blocked = quotaDecision({ signedIn: false, paidPlan: false, used: 2, paperAlreadyCounted: false, limit: 2 });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);

    const paid = quotaDecision({ signedIn: true, paidPlan: true, used: 9, paperAlreadyCounted: false, limit: 2 });
    assert.deepEqual(paid, { allowed: true, remaining: null, watermark: false, consume: false });
  });
});

describe("GCC pricing values", () => {
  it("shows School Network as SAR 3,500/year beside AED 3,500/year", () => {
    const school = LANDING_PRICING.find((plan) => plan.name === "School Network");
    assert.ok(school);
    assert.equal(school?.gcc.includes("SAR 3,500/year (school seats)"), true);
    assert.equal(school?.gcc.includes("AED 3,500/year (25 seats)"), true);
    assert.equal(school?.gcc.some((price) => price.includes("SAR 1,800")), false);
  });
});

describe("Public builder middleware", () => {
  it("keeps /builder public for logged-out visitors", () => {
    const builder = middleware(new NextRequest("http://localhost:3000/builder"));
    assert.equal(builder.status, 200);
  });
});
