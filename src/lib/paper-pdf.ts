import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const WINDOWS_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
];

const LINUX_CANDIDATES = [
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/microsoft-edge",
  "/usr/bin/microsoft-edge-stable",
  "/opt/google/chrome/chrome",
  "/opt/microsoft/msedge/msedge",
  "/snap/bin/chromium",
];

const PATH_NAMES = [
  "google-chrome",
  "google-chrome-stable",
  "chromium",
  "chromium-browser",
  "chrome",
  "msedge",
  "microsoft-edge",
  "microsoft-edge-stable",
];

async function exists(file: string) {
  try {
    await access(file, constants.X_OK);
    return true;
  } catch {
    try {
      await access(file, constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }
}

function pathCandidates() {
  const dirs = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const names = process.platform === "win32"
    ? PATH_NAMES.flatMap((name) => [`${name}.exe`, name])
    : PATH_NAMES;
  return dirs.flatMap((dir) => names.map((name) => path.join(dir, name)));
}

export async function findPdfBrowser() {
  if (process.env.MIQYAS_PDF_FALLBACK === "1") return null;
  const overrides = [
    process.env.CHROME_PATH,
    process.env.GOOGLE_CHROME_BIN,
    process.env.EDGE_PATH,
    process.env.BROWSER_PATH,
  ].filter((value): value is string => Boolean(value && value.trim()));

  const candidates = [
    ...overrides,
    ...(process.platform === "win32" ? WINDOWS_CANDIDATES : LINUX_CANDIDATES),
    ...pathCandidates(),
  ];

  const localAppData = process.env.LOCALAPPDATA;
  if (process.platform === "win32" && localAppData) {
    candidates.push(path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"));
    candidates.push(path.join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"));
  }

  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    if (await exists(candidate)) return candidate;
  }
  return null;
}

export async function renderUrlToPdf(url: string, browserPath: string) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "miqyas-pdf-"));
  const out = path.join(dir, "paper.pdf");
  const profile = path.join(dir, "chrome-profile");
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        browserPath,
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
        else reject(new Error(stderr.trim() || `Browser PDF export failed (${code})`));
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
