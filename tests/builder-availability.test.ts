import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatChapterCountChip,
  mcqsExceedAvailable,
  setsPossibleWithoutRepeating,
  sumSelectedChapterCounts,
} from "../src/lib/builder-availability";

const biology = {
  ch1: { mcq: 104, short: 12, long: 5 },
  ch2: { mcq: 40, short: 8, long: 2 },
  ch3: { mcq: 18, short: 0, long: 0 },
};

describe("builder chapter availability and sets", () => {
  it("sums only the selected chapters, per type", () => {
    assert.deepEqual(sumSelectedChapterCounts(biology, ["ch1", "ch3"]), { mcq: 122, short: 12, long: 5 });
    assert.deepEqual(sumSelectedChapterCounts(biology, []), { mcq: 0, short: 0, long: 0 });
    assert.deepEqual(sumSelectedChapterCounts(biology, ["missing"]), { mcq: 0, short: 0, long: 0 });
  });

  it("counts full sets that can be built without repeating MCQs", () => {
    assert.equal(setsPossibleWithoutRepeating(104, 20), 5);
    assert.equal(setsPossibleWithoutRepeating(40, 20), 2);
    assert.equal(setsPossibleWithoutRepeating(19, 20), 0);
    assert.equal(setsPossibleWithoutRepeating(100, 100), 1);
    assert.equal(setsPossibleWithoutRepeating(80, 0), 0);
  });

  it("warns when the requested MCQ count is above the selected pool", () => {
    assert.equal(mcqsExceedAvailable(20, 19), true);
    assert.equal(mcqsExceedAvailable(20, 20), false);
    assert.equal(mcqsExceedAvailable(40, 122), false);
  });

  it("formats the muted chapter count chip", () => {
    assert.equal(formatChapterCountChip({ mcq: 104, short: 12, long: 5 }), "MCQ 104 · Short 12 · Long 5");
  });
});
