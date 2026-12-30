import { randomBytes } from "node:crypto";

export type AcademicPreviewKind = "syllabus" | "datesheet" | "revision" | "certificates";

export type AcademicPreviewEntry = {
  kind: AcademicPreviewKind;
  payload: unknown;
  expiresAt: number;
};

const TTL_MS = 3 * 60 * 1000;
const previews = new Map<string, AcademicPreviewEntry>();

function sweep() {
  const now = Date.now();
  for (const [token, entry] of previews) {
    if (entry.expiresAt <= now) previews.delete(token);
  }
}

export function storeAcademicPreview(kind: AcademicPreviewKind, payload: unknown) {
  sweep();
  const token = randomBytes(24).toString("hex");
  previews.set(token, { kind, payload, expiresAt: Date.now() + TTL_MS });
  return token;
}

export function readAcademicPreview(token: string) {
  sweep();
  return previews.get(token) ?? null;
}

export function dropAcademicPreview(token: string) {
  previews.delete(token);
}
