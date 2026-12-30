import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type AcademicPreviewKind = "syllabus" | "datesheet" | "revision" | "certificates";

export type AcademicPreviewEntry = {
  kind: AcademicPreviewKind;
  payload: unknown;
  expiresAt: number;
};

const TOKEN_RE = /^[a-f0-9]{16,64}$/;
const TTL_MS = 10 * 60 * 1000;
const PREVIEW_DIR = path.join(os.tmpdir(), "miqyas-academic-previews");

export function isAcademicPreviewToken(token: string) {
  return TOKEN_RE.test(token);
}

function previewPath(token: string) {
  return path.join(PREVIEW_DIR, `${token}.json`);
}

async function ensurePreviewDir() {
  await mkdir(PREVIEW_DIR, { recursive: true });
}

async function sweepExpiredPreviews() {
  await ensurePreviewDir();
  const now = Date.now();
  const files = await readdir(PREVIEW_DIR).catch(() => [] as string[]);
  await Promise.all(
    files.map(async (file) => {
      if (!file.endsWith(".json")) return;
      const full = path.join(PREVIEW_DIR, file);
      try {
        const info = await stat(full);
        if (now - info.mtimeMs > TTL_MS) await unlink(full);
      } catch {
        /* ignore races while sweeping */
      }
    }),
  );
}

export async function storeAcademicPreview(kind: AcademicPreviewKind, payload: unknown) {
  await sweepExpiredPreviews();
  const token = randomBytes(24).toString("hex");
  const entry: AcademicPreviewEntry = { kind, payload, expiresAt: Date.now() + TTL_MS };
  await writeFile(previewPath(token), JSON.stringify(entry), "utf8");
  return token;
}

export async function readAcademicPreview(token: string) {
  if (!isAcademicPreviewToken(token)) return null;
  try {
    const raw = await readFile(previewPath(token), "utf8");
    const entry = JSON.parse(raw) as AcademicPreviewEntry;
    if (!entry || typeof entry !== "object" || entry.expiresAt <= Date.now()) {
      await dropAcademicPreview(token);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

export async function dropAcademicPreview(token: string) {
  if (!isAcademicPreviewToken(token)) return;
  await unlink(previewPath(token)).catch(() => undefined);
}
