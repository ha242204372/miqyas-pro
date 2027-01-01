import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { englishCopy, englishOptionCopies, hasEnglishOptions } from "../src/lib/english-copy";

describe("english copy of Urdu-only rows", () => {
  it("hides English when it repeats the Urdu or is Arabic script", () => {
    assert.equal(englishCopy("ہائیڈروکسونیم آئن کا فارمولا ہے:", "ہائیڈروکسونیم آئن کا فارمولا ہے:"), "");
    assert.equal(englishCopy("ہائیڈروکسونیم آئن کا فارمولا ہے:", null), "");
    assert.equal(englishCopy("The man-made polymer is:", "انسان کا بنایا ہوا پولیمر ہے:"), "The man-made polymer is:");
    assert.deepEqual(englishOptionCopies(["H₃O⁺", "OH⁻"], ["H₃O⁺", "OH⁻"]), ["", ""]);
    assert.equal(hasEnglishOptions(["", "", "", ""], ["H₂O", "H₃O⁺", "OH⁻", "H₂O₂"]), false);
    assert.equal(hasEnglishOptions(["Starch", "Protein"], ["نشاستہ", "پروٹین"]), true);
  });
});
