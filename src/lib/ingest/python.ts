import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { pythonCandidates } from "@/lib/python-bin";

export function runIngestPython(args: string[], timeout = 120000) {
  const script = join(process.cwd(), "scripts", "ingest-engine-extract.py");
  let lastError = "Python extractor did not run.";
  for (const bin of pythonCandidates()) {
    const prefix = bin === "py" ? ["-3"] : [];
    const result = spawnSync(bin, [...prefix, script, ...args], {
      encoding: "utf8",
      timeout,
      maxBuffer: 30 * 1024 * 1024,
    });
    if (result.error && "code" in result.error && result.error.code === "ENOENT") {
      if (lastError === "Python extractor did not run.") {
        lastError = `Python was not found (${bin}).`;
      }
      continue;
    }
    if (result.status === 0 && result.stdout.trim()) {
      return { stdout: result.stdout, stderr: result.stderr ?? "" };
    }
    lastError = (result.stderr || result.stdout || result.error?.message || `Extractor exited ${result.status}`).trim();
  }
  throw new Error(lastError);
}
