import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, it } from "node:test";
import { bidiOrderDiffers, repairUrduBidi } from "../src/lib/ingest/bidi-repair";
import { confidenceFromReasons, isReadyScore } from "../src/lib/ingest/confidence";
import { runRowGates } from "../src/lib/ingest/gates";
import { evaluateQuestion } from "../src/lib/ingest/parse";
import { listProfiles, profileForSubject } from "../src/lib/ingest/profiles";
import { publicExtractorError, runIngestPython } from "../src/lib/ingest/python";
import { parseIngestText } from "../src/lib/ingest/text";
import { pythonCandidates } from "../src/lib/python-bin";

describe("ingest engine profiles", () => {
  it("registers the reviewed subject extractors", () => {
    const ids = listProfiles().map((item) => item.id);
    for (const id of [
      "biology-table",
      "maths",
      "physics",
      "chemistry",
      "chemistry-tech-urdu",
      "general-science",
      "english-split-number",
      "urdu-only-rtl",
    ]) {
      assert.ok(ids.includes(id as (typeof ids)[number]), id);
    }
    assert.equal(profileForSubject("mathematics"), "maths");
    assert.equal(profileForSubject("biology"), "biology-table");
  });
});

describe("ingest row gates", () => {
  const glyphs = { superscript: false, subscript: false, times: false, sqrt: false, logBase: false };

  it("marks a complete unique row ready", () => {
    const reasons = runRowGates({
      stemEn: "Which branch studies classification?",
      stemUr: "کون سی شاخ درجہ بندی کا مطالعہ کرتی ہے؟",
      optionsEn: ["Taxonomy", "Physiology", "Anatomy", "Ecology"],
      optionsUr: ["ٹیکسونومی", "فزیالوجی", "اناٹومی", "ایکالوجی"],
      correctOptionIndex: 0,
      glyphs,
      extractorReasons: [],
    });
    assert.deepEqual(reasons, []);
    assert.equal(isReadyScore(confidenceFromReasons(reasons), reasons), true);
  });

  it("names empty Urdu options and identical options", () => {
    const empty = runRowGates({
      stemEn: "Log(0) = ......",
      stemUr: "Log(0) = ......",
      optionsEn: ["Positive", "Negative", "Zero", "Undefined"],
      optionsUr: ["مثبت", "منفی", "", "غیر واضح"],
      correctOptionIndex: 3,
      glyphs,
      extractorReasons: [],
    });
    assert.ok(empty.includes("Urdu option C empty"));

    const identical = runRowGates({
      stemEn: "Choose",
      stemUr: "",
      optionsEn: ["Same", "Same", "Other", "Last"],
      optionsUr: ["", "", "", ""],
      correctOptionIndex: 0,
      glyphs,
      extractorReasons: [],
    });
    assert.ok(identical.includes("options identical"));
  });

  it("drops confidence below Ready when a gate fails", () => {
    const score = confidenceFromReasons(["Urdu option C empty"]);
    assert.ok(score < 95);
  });
});

describe("shared Urdu bidi repair", () => {
  it("restores a reversed log equation", () => {
    const repaired = repairUrduBidi("اگر 0.3010 = log 2 ہوتو log 200 ہے:", "If log 2 = 0.3010, then log 200 is:");
    assert.match(repaired, /log 2 = 0\.3010/);
    assert.equal(bidiOrderDiffers("If log 2 = 0.3010, then log 200 is:", repaired), false);
  });

  it("restores a reversed scale", () => {
    const repaired = repairUrduBidi(
      "1 m 10 = cm پیمانے کے مطابق ڈرائنگ میں 1.3 cm کا خط ظاہر کرتا ہے:",
      "Using a scale of 1 cm = 10 m, a line of 1.3 cm on the drawing represents:",
    );
    assert.match(repaired, /1 cm = 10 m/);
  });

  it("restores a reversed angle equality", () => {
    const repaired = repairUrduBidi(
      "ΔGHI میں 68∘ = m∠G اور 50∘ = m∠H ہے۔ تو m∠I ہے:",
      "In ΔGHI, m∠G = 68° and m∠H = 50°. Then m∠I is:",
    );
    assert.match(repaired, /m∠G = 68°/);
    assert.match(repaired, /m∠H = 50°/);
  });
});

describe("source fingerprint buckets", () => {
  it("maps each ingest profile onto the seed tag prefix", async () => {
    const { PROFILE_SEED_TAG_PREFIX, seedTagPrefixForSubject, sourceQuestionTag } = await import(
      "../src/lib/ingest-source-tag"
    );
    assert.equal(PROFILE_SEED_TAG_PREFIX["chemistry-tech-urdu"], "adnan-chemtech9");
    assert.equal(seedTagPrefixForSubject("chemistry-tech"), "adnan-chemtech9");
    assert.equal(seedTagPrefixForSubject("mathematics"), "adnan-maths9");
    assert.equal(seedTagPrefixForSubject("biology"), "adnan-bio9");
    assert.equal(seedTagPrefixForSubject("general-science"), "adnan-gensci9");
    assert.equal(sourceQuestionTag("adnan-chemtech9", 2, 42), "adnan-chemtech9-ch2-q42");
  });

  it("marks a row Already in bank when the chapter source tag exists even if the stem changed", () => {
    const row = evaluateQuestion(
      {
        number: 42,
        stemEn: "",
        stemUr: "تیسرے شیل 3( = n ) میں سب شیلز ہوتے ہیں:",
        optionsEn: ["", "", "", ""],
        optionsUr: ["s", "p", "s, p and d", "d"],
        answer: "C",
        page: 1,
        valid: false,
        reasons: ["symbol lost"],
      },
      41,
      [
        {
          id: "saved-q42",
          chapterId: "ch-2",
          stemEn: "تیسرے شیل (n = 3) میں سب شیلز ہوتے ہیں:",
          stemUr: "تیسرے شیل (n = 3) میں سب شیلز ہوتے ہیں:",
          syllabusTags: ["adnan-chemtech9", "adnan-chemtech9-ch2", "adnan-chemtech9-ch2-q42"],
        },
      ],
      "ch-2",
      { prefix: "adnan-chemtech9", chapterNumber: 2 },
    );
    assert.equal(row.bucket, "already_in_bank");
    assert.equal(row.duplicateMatch?.id, "saved-q42");
  });
});

describe("evaluateQuestion buckets", () => {
  it("never marks a parse as saved and scores a clean row Ready", () => {
    const row = evaluateQuestion(
      {
        number: 1,
        stemEn: "Which branch studies classification?",
        stemUr: "کون سی شاخ درجہ بندی کا مطالعہ کرتی ہے؟",
        optionsEn: ["Taxonomy", "Physiology", "Anatomy", "Ecology"],
        optionsUr: ["ٹیکسونومی", "فزیالوجی", "اناٹومی", "ایکالوجی"],
        answer: "A",
        page: 1,
        valid: true,
        reasons: [],
      },
      0,
    );
    assert.equal(row.bucket, "ready");
    assert.equal(row.confidence, 100);
  });
});

describe("ingest python UTF-8 stdout", () => {
  const pdf = join(process.cwd(), "tests/fixtures/gold/pdfs/maths-ch2.pdf");

  it("keeps extractor JSON as UTF-8 when PYTHONIOENCODING is cp1252", (t) => {
    const env = { ...process.env, PYTHONIOENCODING: "cp1252", PYTHONUTF8: "0" };
    let result: ReturnType<typeof spawnSync> | null = null;
    let lastError = "Python was not found.";
    for (const bin of pythonCandidates()) {
      const prefix = bin === "py" ? ["-3"] : [];
      const attempt = spawnSync(bin, [...prefix, "scripts/ingest-engine-extract.py", "--detect", "--pdf", pdf], {
        encoding: "buffer",
        env,
        timeout: 30000,
      });
      if (attempt.error && "code" in attempt.error && attempt.error.code === "ENOENT") {
        lastError = `Python was not found (${bin}).`;
        continue;
      }
      if (attempt.status === 9009) {
        lastError = `Python launcher ${bin} is the Microsoft Store alias.`;
        continue;
      }
      result = attempt;
      break;
    }
    if (!result) {
      t.skip(lastError);
      return;
    }
    const stderr = result.stderr.toString("utf8");
    assert.equal(result.status, 0, stderr);
    assert.doesNotMatch(stderr, /UnicodeEncodeError/);
    const stdout = result.stdout.toString("utf8");
    const parsed = JSON.parse(stdout) as { headerText?: string; fingerprint?: { urduChars?: number } };
    assert.ok((parsed.headerText ?? "").length > 0);
    assert.ok((parsed.fingerprint?.urduChars ?? 0) > 0);
    assert.equal(Buffer.from(stdout, "utf8").toString("utf8"), stdout);
  });

  it("runIngestPython overrides a cp1252 process env and hides raw tracebacks", () => {
    const previousEncoding = process.env.PYTHONIOENCODING;
    const previousUtf8 = process.env.PYTHONUTF8;
    process.env.PYTHONIOENCODING = "cp1252";
    process.env.PYTHONUTF8 = "0";
    try {
      const { stdout } = runIngestPython(["--detect", "--pdf", pdf], 30000);
      const parsed = JSON.parse(stdout) as { headerText?: string };
      assert.ok((parsed.headerText ?? "").length > 0);
    } finally {
      if (previousEncoding === undefined) delete process.env.PYTHONIOENCODING;
      else process.env.PYTHONIOENCODING = previousEncoding;
      if (previousUtf8 === undefined) delete process.env.PYTHONUTF8;
      else process.env.PYTHONUTF8 = previousUtf8;
    }
    assert.equal(
      publicExtractorError("Traceback (most recent call last):\nUnicodeEncodeError: 'charmap' codec can't encode"),
      "The PDF could not be read.",
    );
  });
});

describe("ingest text parser", () => {
  it("writes numeric options to Urdu when the stem is Arabic script", async () => {
    const { parseIngestText } = await import("../src/lib/ingest/text");
    const result = parseIngestText({
      text: `1. اٹامک ماس اسکیل پر سلفر-32 کے ایک ایٹم کا ماس ہے:
A. 32.000 amu
B. 16.000 amu
C. 31.972 amu
D. 30.972 amu
Answer: C`,
      profile: "chemistry-tech-urdu",
      subjectSlug: "chemistry-tech",
    });
    assert.equal(result.questions.length, 1);
    assert.equal(result.questions[0]?.stemEn, "");
    assert.match(result.questions[0]?.stemUr ?? "", /سلفر/);
    assert.deepEqual(result.questions[0]?.optionsUr, ["32.000 amu", "16.000 amu", "31.972 amu", "30.972 amu"]);
    assert.deepEqual(result.questions[0]?.optionsEn, ["", "", "", ""]);
    assert.equal(result.questions[0]?.bucket, "ready");
  });

  it("keeps Latin-letter and numeric options in Urdu when the stem is Arabic script", async () => {
    const { parseIngestText } = await import("../src/lib/ingest/text");
    const letters = parseIngestText({
      text: `1. تیسرے شیل (n = 3) میں سب شیلز ہوتے ہیں:
A. s and p
B. s only
C. s, p and d
D. s, p, d and f
Answer: C`,
      profile: "chemistry-tech-urdu",
      subjectSlug: "chemistry-tech",
    });
    assert.equal(letters.questions[0]?.stemEn, "");
    assert.match(letters.questions[0]?.stemUr ?? "", /شیل/);
    assert.deepEqual(letters.questions[0]?.optionsUr, ["s and p", "s only", "s, p and d", "s, p, d and f"]);
    assert.deepEqual(letters.questions[0]?.optionsEn, ["", "", "", ""]);

    const numbers = parseIngestText({
      text: `1. اٹامک ماس اسکیل پر سلفر-32 کے ایک ایٹم کا ماس ہے:
A. 32.000 amu
B. 16.000 amu
C. 31.972 amu
D. 30.972 amu
Answer: C`,
      profile: "chemistry-tech-urdu",
      subjectSlug: "chemistry-tech",
    });
    assert.equal(numbers.questions[0]?.stemEn, "");
    assert.deepEqual(numbers.questions[0]?.optionsUr, ["32.000 amu", "16.000 amu", "31.972 amu", "30.972 amu"]);
    assert.deepEqual(numbers.questions[0]?.optionsEn, ["", "", "", ""]);
  });

  it("parses pasted MCQs through the same gates", () => {
    const result = parseIngestText({
      text: `1. What is the value of 3^2 + 2?
A. 9
B. 11
C. 12
D. 15
Answer: B`,
      subjectSlug: "mathematics",
    });
    assert.equal(result.engine, "text");
    assert.equal(result.questions.length, 1);
    assert.equal(result.questions[0]?.answer, "B");
    assert.equal(result.saved, false);
  });
});
