export function draftIdentity(stem: string) {
  let text = stem.replace(/\r/g, " ").replace(/\s+/g, " ").trim();
  text = text.replace(/^(?:Q(?:uestion)?\s*\d+[:.)-]?\s*)/i, "");
  text = text.replace(/\s+Answer\s*:.*$/i, "");
  text = text.replace(/\s+[A-D][).]\s+.*$/i, "");
  return text.trim().toLowerCase();
}
