import { randomBytes } from "node:crypto";
import type { PaperDTO } from "@/lib/types";

type PreviewEntry = {
  paper: PaperDTO;
  expiresAt: number;
};

const TTL_MS = 2 * 60 * 1000;
const previews = new Map<string, PreviewEntry>();

function sweep() {
  const now = Date.now();
  for (const [token, entry] of previews) {
    if (entry.expiresAt <= now) previews.delete(token);
  }
}

export function storePaperPreview(paper: PaperDTO) {
  sweep();
  const token = randomBytes(24).toString("hex");
  previews.set(token, { paper, expiresAt: Date.now() + TTL_MS });
  return token;
}

export function readPaperPreview(token: string) {
  sweep();
  const entry = previews.get(token);
  if (!entry) return null;
  return entry.paper;
}

export function dropPaperPreview(token: string) {
  previews.delete(token);
}
