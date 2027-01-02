import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createLocalProvider } from "../src/lib/smart-import/adapters/local";
import type { ExtractPageInput } from "../src/lib/smart-import/provider";
import { pythonCandidates } from "../src/lib/python-bin";

const REPORT_DIR = join(process.cwd(), "reports");

function sampleRoot() {
  const fromEnv = process.env.SMART_IMPORT_REAL_SAMPLE_DIR?.trim();
  return fromEnv || join(process.cwd(), ".cache/smart-import-real");
}

async function main() {
  const root = sampleRoot();
  const indexPath = join(root, "index.json");
  if (!existsSync(indexPath)) {
    throw new Error(
      `Real-sample eval needs SMART_IMPORT_REAL_SAMPLE_DIR (or .cache/smart-import-real) with index.json. Looked in ${root}`,
    );
  }
  const index = JSON.parse(readFileSync(indexPath, "utf8")) as { pages: string[] };
  const provider = createLocalProvider("tesseract");
  const pages = [];
  const label = process.env.SMART_IMPORT_REAL_EVAL_LABEL?.trim() || "local_tesseract";

  for (const id of index.pages) {
    const truth = JSON.parse(readFileSync(join(root, "truth", `${id}.json`), "utf8")) as {
      file: string;
      mimeType: ExtractPageInput["mimeType"];
    };
    const bytes = readFileSync(join(root, truth.file));
    const result = await provider.extractPage({
      jobId: "real-eval",
      fileId: id,
      pageNumber: 1,
      imageBytes: bytes,
      mimeType: truth.mimeType,
      language: "en",
      questionType: "mcq",
      timeoutMs: 25_000,
    });
    pages.push({ id, result });
    console.log(`${id}: ${result.pageClassification} drafts=${result.drafts.length} latencyMs=${result.cost.latencyMs}`);
  }

  mkdirSync(REPORT_DIR, { recursive: true });
  const rawPath = join(root, `eval-raw-${label}.json`);
  writeFileSync(rawPath, JSON.stringify({ provider: "local_tesseract", pages }, null, 2));

  const outJson = join(REPORT_DIR, `smart-import-real-eval-${label}.json`);
  const outMd = join(REPORT_DIR, `smart-import-real-eval-${label}.md`);
  let last = "Python was not found.";
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const run = spawnSync(
      bin,
      [
        ...prefix,
        join(process.cwd(), "scripts/smart_import/real_metrics.py"),
        "--results",
        rawPath,
        "--truth-dir",
        join(root, "truth"),
        "--out-json",
        outJson,
        "--out-md",
        outMd,
        "--label",
        label,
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
