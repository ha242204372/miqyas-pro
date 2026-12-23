import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function chromeBinary() {
  return process.env.CHROME_PATH || process.env.GOOGLE_CHROME_BIN || "/opt/google/chrome/chrome";
}

export async function renderUrlToPdf(url: string) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "miqyas-pdf-"));
  const out = path.join(dir, "paper.pdf");
  const profile = path.join(dir, "chrome-profile");
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        chromeBinary(),
        [
          "--headless=new",
          "--disable-gpu",
          "--no-sandbox",
          "--disable-dev-shm-usage",
          "--no-first-run",
          "--no-default-browser-check",
          `--user-data-dir=${profile}`,
          "--no-pdf-header-footer",
          `--print-to-pdf=${out}`,
          "--virtual-time-budget=20000",
          url,
        ],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
      let stderr = "";
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("PDF export timed out"));
      }, 45000);
      child.stderr.on("data", (chunk) => {
        stderr += String(chunk);
      });
      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on("exit", (code) => {
        clearTimeout(timer);
        if (code === 0) resolve();
        else reject(new Error(stderr.trim() || `Chrome PDF export failed (${code})`));
      });
    });
    const bytes = await readFile(out);
    if (bytes.subarray(0, 5).toString() !== "%PDF-") {
      throw new Error("PDF export did not produce a valid PDF");
    }
    return bytes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
