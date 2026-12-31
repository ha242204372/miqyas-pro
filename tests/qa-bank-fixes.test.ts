import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { freePaperQuotaHeaders } from "../src/lib/builder-export-guard";

type Bank = {
  chapters: {
    chapter: number;
    questions: {
      number: number;
      stemEn: string;
      stemUr: string;
      optionsEn: string[];
      optionsUr: string[];
      answer: string;
    }[];
  }[];
};

function load(name: string) {
  return JSON.parse(readFileSync(path.join("src/db/data", name), "utf8")) as Bank;
}

describe("QA bank repairs", () => {
  it("keeps General Science chapter 6 question 5 aligned with the PDF", () => {
    const bank = load("general-science-9-adnan.json");
    const chapter = bank.chapters.find((item) => item.chapter === 6);
    const question = chapter?.questions.find((item) => item.number === 5);
    assert.ok(question);
    assert.equal(question?.stemEn, "Ozone forms a protective layer in:");
    assert.deepEqual(question?.optionsEn, ["Troposphere", "Stratosphere", "Mesosphere", "Thermosphere"]);
    assert.equal(question?.answer, "B");
    assert.equal(question?.stemUr, "اوزون گیس ایٹماسفیئر کی کس تہہ میں حفاظتی غلاف بناتی ہے؟");
    assert.deepEqual(question?.optionsUr, ["ٹروپوسفیئر", "سٹریٹوسفیئر", "میزوسفیئر", "تھرموسفیئر"]);
  });

  it("restores the Maths chapter 12 mean stem to English token order", () => {
    const bank = load("mathematics-9-adnan.json");
    const chapter = bank.chapters.find((item) => item.chapter === 12);
    const question = chapter?.questions.find((item) => item.number === 77);
    assert.equal(question?.stemEn, "If x̄ = 15.9, A = 12.5 and n = 10, then ΣD is:");
    assert.equal(question?.stemUr, "اگر x̄ = 15.9، A = 12.5 اور n = 10 ہو تو ΣD ہے:");
  });

  it("returns the free-paper remainder on the download response", () => {
    assert.deepEqual(freePaperQuotaHeaders(1), { "X-Free-Papers-Remaining": "1" });
    assert.deepEqual(freePaperQuotaHeaders(null), {});
  });
});
