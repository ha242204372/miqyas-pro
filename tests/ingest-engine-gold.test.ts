import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GOLD_SET, runGoldFile } from "../src/lib/ingest/gold";

describe("ingest gold set", () => {
  it("reads the 8 gold PDFs with 0 wrong answers and reports Ready", { timeout: 180000 }, async () => {
    const rows = [];
    for (const file of GOLD_SET) {
      const result = await runGoldFile(file);
      rows.push(result);
      console.log(
        `${result.id}\tReady ${result.ready}\tNeeds fix ${result.needsFix}\tAlready in bank ${result.alreadyInBank}\twrong ${result.wrongAnswers}\tbankReady ${result.readyPct.toFixed(1)}%\tmissing ${result.missingBankRows}`,
      );
      if (result.readyPct < 95) {
        console.log(`  reasons ${JSON.stringify(result.reasons)}`);
      }
    }
    console.table(
      rows.map((row) => ({
        file: row.id,
        Ready: row.ready,
        "Needs fix": row.needsFix,
        "Already in bank": row.alreadyInBank,
        "wrong answers": row.wrongAnswers,
        "bank Ready %": Number(row.readyPct.toFixed(1)),
      })),
    );
    for (const row of rows) {
      assert.equal(row.wrongAnswers, 0, `${row.id} has wrong answers`);
      assert.equal(row.missingBankRows, 0, `${row.id} missed bank rows`);
    }
  });
});
