import { spawnSync } from "child_process";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { inflateSync } from "zlib";
import { cleanPdfText } from "@/lib/pdf-mcq";

export type ExtractedPdfText = {
  pageCount: number;
  text: string;
  engine: "pymupdf" | "pdfjs";
};

type TextItem = { str: string; y: number };

function decodeActualHex(hex: string) {
  const raw = hex.replace(/\s+/g, "");
  if (raw.toUpperCase().startsWith("FEFF")) {
    let out = "";
    for (let i = 4; i + 4 <= raw.length; i += 4) {
      out += String.fromCharCode(Number.parseInt(raw.slice(i, i + 4), 16));
    }
    return cleanPdfText(out);
  }
  return "";
}

function usableActual(text: string) {
  const letters = text.match(/[\u0600-\u06FF]/g) ?? [];
  return letters.length >= 1 && text.length >= 3;
}

function mergeActualText(lines: string[], actuals: string[]) {
  if (!actuals.length) return lines;
  const merged: string[] = [];
  let cursor = 0;
  for (const line of lines) {
    if (/[\u0600-\u06FF]/.test(line) && cursor < actuals.length) {
      merged.push(actuals[cursor] ?? line);
      cursor += 1;
      continue;
    }
    merged.push(line);
  }
  merged.push(...actuals.slice(cursor));
  return merged.filter((line, index) => index === 0 || line !== merged[index - 1]);
}

function pdfStreams(buffer: Buffer) {
  const latin = buffer.toString("latin1");
  const streams: string[] = [];
  let idx = 0;
  while (idx < latin.length) {
    const streamAt = latin.indexOf("stream", idx);
    if (streamAt < 0) break;
    if (streamAt >= 3 && latin.slice(streamAt - 3, streamAt) === "end") {
      idx = streamAt + 6;
      continue;
    }
    let start = streamAt + 6;
    if (latin[start] === "\r") start += 1;
    if (latin[start] === "\n") start += 1;
    const end = latin.indexOf("endstream", start);
    if (end < 0) break;
    let slice = buffer.subarray(start, end);
    while (slice.length && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13)) {
      slice = slice.subarray(0, slice.length - 1);
    }
    const header = latin.slice(Math.max(0, streamAt - 240), streamAt);
    let decoded = slice.toString("latin1");
    if (/FlateDecode/.test(header)) {
      try {
        decoded = inflateSync(slice).toString("latin1");
      } catch {
        decoded = "";
      }
    }
    if (decoded) streams.push(decoded);
    idx = end + 9;
  }
  return streams;
}

function actualTextLines(buffer: Buffer) {
  const lines: string[] = [];
  for (const stream of pdfStreams(buffer)) {
    for (const match of stream.matchAll(/\/ActualText\s*<([0-9A-Fa-f]+)>/g)) {
      const text = decodeActualHex(match[1] ?? "");
      if (usableActual(text)) lines.push(text);
    }
  }
  return lines;
}

function groupLines(items: TextItem[]) {
  const lines: { y: number; parts: string[] }[] = [];
  for (const item of items) {
    const text = cleanPdfText(item.str);
    if (!text) continue;
    const current = lines[lines.length - 1];
    // Same-line Nastaleeq spans can sit on different raw y values.
    // Compare against the first item on the line and never re-sort that line by y.
    if (current && Math.abs(item.y - current.y) <= 7) {
      current.parts.push(text);
      continue;
    }
    lines.push({ y: item.y, parts: [text] });
  }
  return lines
    .slice()
    .sort((a, b) => b.y - a.y)
    .map((line) => cleanPdfText(line.parts.join(" ")))
    .filter(Boolean);
}

async function extractWithPdfJs(buffer: Buffer): Promise<ExtractedPdfText> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loading = getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
  });
  const doc = await loading.promise;
  if (doc.numPages < 1) throw new Error("PDF has no pages");
  const lines: string[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const items: TextItem[] = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const transform = "transform" in item ? item.transform : [1, 0, 0, 1, 0, 0];
      items.push({
        str: item.str,
        y: Number(transform[5] ?? 0),
      });
    }
    lines.push(...groupLines(items));
  }
  await doc.destroy();
  const text = mergeActualText(lines, actualTextLines(buffer)).join("\n");
  return { pageCount: doc.numPages, text, engine: "pdfjs" };
}

function extractWithPython(buffer: Buffer): ExtractedPdfText | null {
  const dir = mkdtempSync(join(tmpdir(), "miqyas-pdf-mcq-"));
  const pdfPath = join(dir, "upload.pdf");
  try {
    writeFileSync(pdfPath, buffer);
    const script = join(process.cwd(), "scripts", "extract-pdf-mcq-text.py");
    for (const bin of ["python3", "python"]) {
      const result = spawnSync(bin, [script, pdfPath], {
        encoding: "utf8",
        timeout: 30000,
        maxBuffer: 20 * 1024 * 1024,
      });
      if (result.status === 0 && result.stdout.trim()) {
        const parsed = JSON.parse(result.stdout) as { pageCount: number; text: string };
        return { pageCount: parsed.pageCount, text: cleanPdfText(parsed.text), engine: "pymupdf" };
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function extractPdfMcqText(buffer: Buffer): Promise<ExtractedPdfText> {
  const python = extractWithPython(buffer);
  if (python && python.pageCount > 0) return python;
  return extractWithPdfJs(buffer);
}
