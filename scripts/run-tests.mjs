import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cpus = typeof os.availableParallelism === "function" ? os.availableParallelism() : os.cpus().length;
const origin = Boolean(process.env.MIQYAS_TEST_ORIGIN?.trim());
const concurrency = origin ? 1 : Math.min(4, Math.max(1, cpus));

const child = spawn(
  process.execPath,
  [
    "--import",
    "tsx",
    "--import",
    "./tests/load-env.ts",
    "--test",
    `--test-concurrency=${concurrency}`,
    "tests/*.test.ts",
  ],
  {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  },
);

child.on("exit", (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code ?? 1);
});
