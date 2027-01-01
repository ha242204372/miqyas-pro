import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pythonCommand } from "../src/lib/python-bin";
import { describe, it } from "node:test";
import { isSeedOwnedQuestion } from "../src/lib/seed-ownership";
import { ingestBankMetadata } from "../src/lib/ingest-bank-meta";
import { subjectSlugFromHeader, matchChapter } from "../src/lib/chapter-match";
import { cleanPdfText, lostMathFormatting, parseMcqText, validatePdfMcqRow } from "../src/lib/pdf-mcq";
import { PTB_CLASS9_EXTRA_SUBJECTS } from "../src/lib/ptb-class9-catalog";

describe("seed purge ownership", () => {
  it("never treats ingest, custom, or Adnan rows as seed-owned", () => {
    assert.equal(isSeedOwnedQuestion({ boardTag: "PDF-MCQ", isCustom: true, syllabusTags: ["ptb-alp-2026"] }), false);
    assert.equal(isSeedOwnedQuestion({ boardTag: "PTB", isCustom: false, syllabusTags: ["adnan-bio9", "adnan-bio9-ch1"] }), false);
    assert.equal(isSeedOwnedQuestion({ boardTag: "PTB", isCustom: false, syllabusTags: ["adnan-mathematics9"] }), false);
    assert.equal(isSeedOwnedQuestion({ boardTag: "PTB", isCustom: true, syllabusTags: ["smart_syllabus_2027"] }), false);
  });

  it("does not let the phase-2 seed rewrite ingested or Adnan tags", () => {
    assert.equal(
      isSeedOwnedQuestion({
        boardTag: "PTB",
        isCustom: false,
        syllabusTags: ["ptb-alp-2026", "ptb-pairing-2026", "adnan-mathematics9", "adnan-mathematics9-ch2"],
      }),
      false,
    );
  });

  it("still recognises rows the PTB seed created", () => {
    assert.equal(
      isSeedOwnedQuestion({ boardTag: "PTB", isCustom: false, syllabusTags: ["smart_syllabus_2027", "ptb-9-physics"] }),
      true,
    );
  });
});

describe("PTB ingest metadata", () => {
  it("saves PTB class 9 bank rows with board PTB and Adnan tags", () => {
    const meta = ingestBankMetadata({
      curriculumSlug: "ptb",
      subjectSlug: "mathematics",
      gradeSlug: "9",
      chapterNumber: 5,
    });
    assert.equal(meta.boardTag, "PTB");
    assert.equal(meta.isCustom, false);
    assert.deepEqual(meta.syllabusTags, [
      "ptb-alp-2026",
      "ptb-pairing-2026",
      "adnan-maths9",
      "adnan-maths9-ch5",
    ]);
  });

  it("uses the Chemistry-Tech seed prefix instead of the subject slug", () => {
    const meta = ingestBankMetadata({
      curriculumSlug: "ptb",
      subjectSlug: "chemistry-tech",
      gradeSlug: "9",
      chapterNumber: 2,
    });
    assert.deepEqual(meta.syllabusTags, [
      "ptb-alp-2026",
      "ptb-pairing-2026",
      "adnan-chemtech9",
      "adnan-chemtech9-ch2",
    ]);
    assert.equal(meta.sourcePrefix, "adnan-chemtech9");
  });

  it("keeps the board tag overridable and does not rewrite other boards", () => {
    const overridden = ingestBankMetadata({
      curriculumSlug: "ptb",
      subjectSlug: "physics",
      gradeSlug: "9",
      chapterNumber: 1,
      boardTag: "PTB-CUSTOM",
    });
    assert.equal(overridden.boardTag, "PTB-CUSTOM");
    const other = ingestBankMetadata({
      curriculumSlug: "fbise",
      subjectSlug: "physics",
      gradeSlug: "9",
      chapterNumber: 1,
    });
    assert.equal(other.boardTag, "FBISE");
    assert.equal(other.isCustom, true);
  });
});

describe("needs_human_review validation", () => {
  const base = {
    stemEn: "The basic unit of life is:",
    stemUr: "",
    optionsEn: ["Tissue", "Organ", "Cell", "Organism"],
    optionsUr: ["", "", "", ""],
    correctOptionIndex: 2,
    difficulty: "medium",
    marks: 1,
    smartSyllabus: "ptb-alp-2026",
  };

  it("flags identical, incomplete, and empty English options", () => {
    assert.match(validatePdfMcqRow({ ...base, optionsEn: ["Cell", "Cell", "Organ", "Tissue"] }).optionsEn ?? "", /needs_human_review/);
    assert.match(validatePdfMcqRow({ ...base, optionsEn: ["Tissue", "Organ", "", ""] }).row ?? "", /needs_human_review/);
    assert.match(validatePdfMcqRow({ ...base, optionsEn: ["", "", "", ""] }).optionsEn ?? "", /needs_human_review/);
  });

  it("flags a lost superscript", () => {
    assert.equal(lostMathFormatting("acceleration is 2 ms-2"), true);
    assert.match(validatePdfMcqRow({ ...base, stemEn: "The unit ms-2 means:" }).row ?? "", /needs_human_review/);
    assert.equal(cleanPdfText("2.5 ms⁻²"), "2.5 ms⁻²");
  });

  it("flags a stem that lost its inline expression", () => {
    assert.match(validatePdfMcqRow({ ...base, stemEn: "Solution of is:" }).row ?? "", /needs_human_review/);
    assert.match(validatePdfMcqRow({ ...base, stemEn: "The simplified form of is:" }).row ?? "", /needs_human_review/);
    assert.match(validatePdfMcqRow({ ...base, stemEn: "The value of =" }).row ?? "", /needs_human_review/);
  });
});

describe("header and junk fallback", () => {
  it("maps Adnan subject headers, including Urdu presentation forms", () => {
    assert.equal(subjectSlugFromHeader("9 (Mathematics)"), "mathematics");
    assert.equal(subjectSlugFromHeader("9 (Physics)\nA mathematical formula"), "physics");
    assert.equal(subjectSlugFromHeader("9 (Chemistry-Tech)"), "chemistry-tech");
    assert.equal(subjectSlugFromHeader("9 (General Science)"), "general-science");
    assert.equal(subjectSlugFromHeader("9 (English)"), "english");
    assert.equal(subjectSlugFromHeader("9 (اخالقیات)"), "ethics");
    assert.equal(subjectSlugFromHeader("9 (اسالمیات الزمی)"), "islamiyat-lazmi");
  });

  it("maps chN filenames onto chapter sort order", () => {
    const chapters = [
      { id: "c1", slug: "chapter-1", nameEn: "Chapter 1", sortOrder: 1 },
      { id: "c5", slug: "linear", nameEn: "Linear equations", sortOrder: 5 },
    ];
    assert.equal(matchChapter({ filename: "ch5.pdf", chapters }).chapterId, "c5");
    const maths = [
      { id: "log", slug: "logarithms", nameEn: "Logarithms", sortOrder: 2 },
      { id: "alg", slug: "algebraic-expressions", nameEn: "Algebraic Expressions", sortOrder: 15 },
      { id: "real", slug: "real-numbers", nameEn: "Real Numbers", sortOrder: 1 },
    ];
    assert.equal(matchChapter({ filename: "ch2.pdf", chapters: maths }).chapterId, "log");
  });

  it("does not turn the Adnan header into a question", () => {
    const rows = parseMcqText(`ADNAN SHEERAZ TEST SYSTEM
9 (Mathematics)
Choose the correct answer.
`);
    assert.equal(rows.length, 0);
  });
});

describe("shared parser fixtures", () => {
  it("reads answer keys that print the label after the pairs", () => {
    const script = path.join("scripts", "extract-adnan-layout.py");
    const result = spawnSync(
      pythonCommand(),
      [
        "-c",
        `import importlib.util; s=importlib.util.spec_from_file_location('l', ${JSON.stringify(script)}); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); key=m.collect_answer_key('1 C\\n2 A\\n3 B\\nAnswer Key\\n', 3); assert key=={1:'C',2:'A',3:'B'}, key; key2=m.collect_answer_key('1 A  2 B\\n3 C  4 D\\n', 4); assert key2[4]=='D'`,
      ],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
  });

  it("keeps superscripts and stacked fractions", () => {
    const script = path.join("scripts", "extract-adnan-layout.py");
    const result = spawnSync(
      pythonCommand(),
      [
        "-c",
        `import importlib.util; s=importlib.util.spec_from_file_location('l', ${JSON.stringify(script)}); m=importlib.util.module_from_spec(s); s.loader.exec_module(m);\nspans=[{'text':'sec','x':10,'y':20,'x1':20,'y1':30,'size':11,'font':'Calibri','flags':0},{'text':'2','x':22,'y':18,'x1':26,'y1':26,'size':8,'font':'Calibri','flags':1},{'text':'1','x':40,'y':18,'x1':44,'y1':26,'size':8,'font':'Calibri','flags':0},{'text':'6','x':40,'y':27,'x1':44,'y1':35,'size':8,'font':'Calibri','flags':0}]\ntext=m.join_latin_math(spans)\nassert '²' in text, text\nassert '1/6' in text, text\nclean=m.sanitize_text('a\\ud800b')\nassert clean=='ab', clean`,
      ],
      { encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr + result.stdout);
  });

  it("lists the four new PTB class 9 subjects", () => {
    assert.deepEqual(
      PTB_CLASS9_EXTRA_SUBJECTS.map((item) => item.slug),
      ["chemistry-tech", "general-science", "ethics", "islamiyat-lazmi"],
    );
  });
});

describe("Physics Adnan gold set", () => {
  it("matches the reviewed Physics gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/physics";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "physics-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 20);
    const missing = gold.rows.some((row) => !existsSync(path.join(fixtureRoot, `ch${row.chapter}.pdf`)));
    if (missing) return;
    const script = path.join("scripts", "extract-physics-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const result = spawnSync(pythonCommand(), [script, path.join(fixtureRoot, `ch${chapter}.pdf`)], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("Mathematics Adnan gold set", () => {
  it("matches the reviewed Mathematics gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/maths";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "mathematics-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 20);
    const missing = gold.rows.some((row) => {
      const lower = path.join(fixtureRoot, `ch${row.chapter}.pdf`);
      const upper = path.join(fixtureRoot, `Ch${row.chapter}.pdf`);
      return !existsSync(lower) && !existsSync(upper);
    });
    if (missing) return;
    const script = path.join("scripts", "extract-mathematics-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const pdf = existsSync(path.join(fixtureRoot, `ch${chapter}.pdf`))
        ? path.join(fixtureRoot, `ch${chapter}.pdf`)
        : path.join(fixtureRoot, `Ch${chapter}.pdf`);
      const result = spawnSync(pythonCommand(), [script, pdf], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("Chemistry Adnan gold set", () => {
  it("matches the reviewed Chemistry gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/chemistry";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "chemistry-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 20);
    const missing = gold.rows.some((row) => {
      const lower = path.join(fixtureRoot, `ch${row.chapter}.pdf`);
      const upper = path.join(fixtureRoot, `Ch${row.chapter}.pdf`);
      return !existsSync(lower) && !existsSync(upper);
    });
    if (missing) return;
    const script = path.join("scripts", "extract-chemistry-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const pdf = existsSync(path.join(fixtureRoot, `ch${chapter}.pdf`))
        ? path.join(fixtureRoot, `ch${chapter}.pdf`)
        : path.join(fixtureRoot, `Ch${chapter}.pdf`);
      const result = spawnSync(pythonCommand(), [script, pdf], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("General Science Adnan gold set", () => {
  it("matches the reviewed General Science gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/General-Science";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "general-science-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 16);
    const missing = gold.rows.some((row) => !existsSync(path.join(fixtureRoot, `ch${row.chapter}.pdf`)));
    if (missing) return;
    const script = path.join("scripts", "extract-general-science-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const pdf = path.join(fixtureRoot, `ch${chapter}.pdf`);
      const result = spawnSync(pythonCommand(), [script, pdf], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("Chemistry-Tech Adnan gold set", () => {
  it("matches the reviewed Chemistry-Tech gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/Chemistry-Tech";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "chemistry-tech-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 11);
    const missing = gold.rows.some((row) => !existsSync(path.join(fixtureRoot, `ch${row.chapter}.pdf`)));
    if (missing) return;
    const script = path.join("scripts", "extract-chemistry-tech-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const pdf = path.join(fixtureRoot, `ch${chapter}.pdf`);
      const result = spawnSync(pythonCommand(), [script, pdf], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("English Adnan gold set", () => {
  it("matches the reviewed English gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/english";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "english-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string | null;
        optionsEn: string[];
        optionsUr: string[] | null;
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 20);
    const missing = gold.rows.some((row) => !existsSync(path.join(fixtureRoot, `ch${row.chapter}.pdf`)));
    if (missing) return;
    const script = path.join("scripts", "extract-english-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const pdf = path.join(fixtureRoot, `ch${chapter}.pdf`);
      const result = spawnSync(pythonCommand(), [script, pdf], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string | null;
          optionsEn: string[];
          optionsUr: string[] | null;
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});

describe("Computer Science Adnan gold set", () => {
  it("matches the reviewed Computer Science gold rows exactly", () => {
    const fixtureRoot = "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/batch2/Computer";
    const gold = JSON.parse(
      readFileSync(path.join("tests", "fixtures", "gold", "computer-science-9-gold.json"), "utf8"),
    ) as {
      rows: {
        chapter: number;
        number: number;
        stemEn: string;
        stemUr: string;
        optionsEn: string[];
        optionsUr: string[];
        answer: string;
      }[];
    };
    assert.equal(gold.rows.length, 20);
    const missing = gold.rows.some((row) => !existsSync(path.join(fixtureRoot, `ch${row.chapter}.pdf`)));
    if (missing) return;
    const script = path.join("scripts", "extract-computer-science-mcqs.py");
    for (const chapter of [...new Set(gold.rows.map((row) => row.chapter))]) {
      const result = spawnSync(pythonCommand(), [script, path.join(fixtureRoot, `ch${chapter}.pdf`)], {
        encoding: "utf8",
        maxBuffer: 20_000_000,
      });
      assert.equal(result.status, 0, result.stderr);
      const extracted = JSON.parse(result.stdout) as {
        questions: {
          number: number;
          stemEn: string;
          stemUr: string;
          optionsEn: string[];
          optionsUr: string[];
          answer: string;
          valid: boolean;
        }[];
      };
      for (const row of gold.rows.filter((item) => item.chapter === chapter)) {
        const found = extracted.questions.find((item) => item.number === row.number);
        assert.ok(found, `ch${chapter} q${row.number} missing`);
        assert.equal(found?.valid, true);
        assert.equal(found?.stemEn, row.stemEn);
        assert.equal(found?.stemUr, row.stemUr);
        assert.deepEqual(found?.optionsEn, row.optionsEn);
        assert.deepEqual(found?.optionsUr, row.optionsUr);
        assert.equal(found?.answer, row.answer);
      }
    }
  });
});
