import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MCQ_MAX, MCQ_MIN, clampMcqCount, mcqCountInRange } from "../src/lib/builder-limits";

describe("builder 20-100 MCQ min/max enforcement", () => {
  it("exposes min 20 and max 100", () => {
    assert.equal(MCQ_MIN, 20);
    assert.equal(MCQ_MAX, 100);
  });

  it("accepts counts inside the range", () => {
    assert.equal(mcqCountInRange(20), true);
    assert.equal(mcqCountInRange(100), true);
    assert.equal(mcqCountInRange(40), true);
  });

  it("rejects counts outside the range", () => {
    assert.equal(mcqCountInRange(19), false);
    assert.equal(mcqCountInRange(101), false);
    assert.equal(mcqCountInRange(0), false);
  });

  it("clamps builder counts to 20-100", () => {
    assert.equal(clampMcqCount(12), 20);
    assert.equal(clampMcqCount(140), 100);
    assert.equal(clampMcqCount(24), 24);
  });
});
