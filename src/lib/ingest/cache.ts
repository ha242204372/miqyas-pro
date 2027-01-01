import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INGEST_ENGINE_VERSION, type IngestParseResult, type IngestProfileId } from "@/lib/ingest/types";

export function ingestCacheRoot() {
  return process.env.MIQYAS_INGEST_CACHE?.trim() || join(process.cwd(), ".cache", "ingest");
}

export function fileHash(bytes: Buffer | Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function cacheDir(hash: string, profile: string) {
  return join(ingestCacheRoot(), `${hash}-${profile}-v${INGEST_ENGINE_VERSION}`);
}

export function readCachedParse(hash: string, profile: string): IngestParseResult | null {
  const path = join(cacheDir(hash, profile), "result.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as IngestParseResult;
  } catch {
    return null;
  }
}

export function writeCachedParse(result: IngestParseResult, pdfBytes: Buffer) {
  const dir = cacheDir(result.fileHash, result.profile);
  mkdirSync(join(dir, "crops"), { recursive: true });
  writeFileSync(join(dir, "source.pdf"), pdfBytes);
  writeFileSync(join(dir, "result.json"), JSON.stringify(result));
}

export function cachedPdfPath(hash: string, profile: IngestProfileId | string) {
  return join(cacheDir(hash, profile), "source.pdf");
}

export function cachedCropPath(hash: string, profile: string, number: number) {
  return join(cacheDir(hash, profile), "crops", `${number}.png`);
}

export function readCachedCrop(hash: string, profile: string, number: number) {
  const path = cachedCropPath(hash, profile, number);
  if (!existsSync(path)) return null;
  return readFileSync(path);
}
