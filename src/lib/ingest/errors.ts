export function publicIngestError(err: unknown, fallback: string) {
  console.error("[ingest]", err);
  const message = err instanceof Error ? err.message : String(err ?? "");
  if (!message.trim()) return fallback;
  if (/Traceback \(most recent call last\)|UnicodeEncodeError|File ".+\.py", line \d+/i.test(message)) {
    return fallback;
  }
  return message.length > 180 ? fallback : message;
}
