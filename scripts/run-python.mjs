import { spawnSync } from "node:child_process";

const override = process.env.MIQYAS_PYTHON?.trim();
const candidates = override
  ? [override]
  : process.platform === "win32"
    ? ["python", "py"]
    : ["python3", "python"];

const args = process.argv.slice(2);
for (const bin of candidates) {
  const prefix = bin === "py" ? ["-3"] : [];
  const result = spawnSync(bin, [...prefix, ...args], { stdio: "inherit" });
  if (result.error && "code" in result.error && result.error.code === "ENOENT") continue;
  process.exit(result.status ?? 1);
}
console.error("Python was not found. Set MIQYAS_PYTHON or install Python.");
process.exit(1);
