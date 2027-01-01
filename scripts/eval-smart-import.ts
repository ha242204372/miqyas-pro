import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createLocalProvider } from "../src/lib/smart-import/adapters/local";
import type { ExtractPageInput } from "../src/lib/smart-import/provider";
import { pythonCandidates } from "../src/lib/python-bin";

const FIXTURE_DIR = join(process.cwd(), "tests/fixtures/smart-import");
const REPORT_DIR = join(process.cwd(), "reports");

async function main() {
  const index = JSON.parse(readFileSync(join(FIXTURE_DIR, "index.json"), "utf8")) as { fixtures: string[] };
  const provider = createLocalProvider("tesseract");
  const fixtures = [];

  for (const id of index.fixtures) {
    const truth = JSON.parse(readFileSync(join(FIXTURE_DIR, `${id}.json`), "utf8")) as {
      file: string;
      mimeType: ExtractPageInput["mimeType"];
    };
    const bytes = readFileSync(join(FIXTURE_DIR, truth.file));
    const result = await provider.extractPage({
      jobId: "eval",
      fileId: id,
      pageNumber: 1,
      imageBytes: bytes,
      mimeType: truth.mimeType,
      language: "en",
      questionType: "mcq",
      timeoutMs: 25_000,
    });
    fixtures.push({ id, result });
    console.log(`${id}: ${result.pageClassification} drafts=${result.drafts.length} latencyMs=${result.cost.latencyMs} usd=${result.cost.estimatedUsd}`);
  }

  mkdirSync(REPORT_DIR, { recursive: true });
  const rawPath = join(REPORT_DIR, "smart-import-eval-raw.json");
  writeFileSync(rawPath, JSON.stringify({ provider: "local_tesseract", fixtures }, null, 2));

  const outJson = join(REPORT_DIR, "smart-import-eval.json");
  const outMd = join(REPORT_DIR, "smart-import-eval.md");
  let last = "Python was not found.";
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const run = spawnSync(
      bin,
      [
        ...prefix,
        join(process.cwd(), "scripts/smart_import/metrics.py"),
        "--results",
        rawPath,
        "--truth-dir",
        FIXTURE_DIR,
        "--out-json",
        outJson,
        "--out-md",
        outMd,
        "--provider",
        "local_tesseract",
      ],
      { encoding: "utf8" },
    );
    if (run.status === 0) {
      process.stdout.write(run.stdout);
      console.log(`Wrote ${outMd} and ${outJson}`);
      return;
    }
    last = run.stderr || run.stdout || last;
  }
  throw new Error(last);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
