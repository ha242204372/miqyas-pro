import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { matchChapter, subjectSlugFromHeader } from "../src/lib/chapter-match";
import { rowIsInvalid, validatePdfMcqRow, type PdfMcqRow } from "../src/lib/pdf-mcq";
import { extractPdfMcqText } from "../src/lib/pdf-mcq-extract";
import { parseMcqLines } from "../src/lib/pdf-mcq";
import { readFileSync } from "node:fs";

const root = process.argv[2] || "/cursor/stores/bot/miqyas-ingest-fixtures-2026-12-31/maths";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (name.toLowerCase().endsWith(".pdf")) out.push(full);
  }
  return out.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function chapterNumber(file: string) {
  const match = path.basename(file).match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

async function main() {
  const files = walk(root);
  console.log(["file", "parsed", "valid", "invalid", "chapter", "reasons"].join("\t"));
  for (const file of files) {
    const buffer = readFileSync(file);
    let rows: PdfMcqRow[] = [];
    let header = "";
    try {
      const extracted = await extractPdfMcqText(buffer);
      header = extracted.text;
      rows = extracted.questions?.length ? extracted.questions : parseMcqLines(extracted.lines);
    } catch (error) {
      console.log([path.relative(root, file), 0, 0, 0, "", error instanceof Error ? error.message : "parse failed"].join("\t"));
      continue;
    }
    const invalid = rows
      .map((row) => {
        const errors = validatePdfMcqRow(row);
        const reasons = [...row.reviewReasons, ...Object.values(errors)].filter(Boolean);
        return { row, invalid: row.needsReview || rowIsInvalid(errors), reasons };
      })
      .filter((item) => item.invalid);
    const slug = subjectSlugFromHeader(header) ?? "";
    const number = chapterNumber(file);
    const chapter = matchChapter({
      filename: path.basename(file),
      headerText: header,
      chapters: number
        ? [{ id: `ch-${number}`, slug: `chapter-${number}`, nameEn: `Chapter ${number}`, sortOrder: number }]
        : [],
    });
    const reasons = [...new Set(invalid.flatMap((item) => item.reasons))].slice(0, 6).join(" | ");
    console.log(
      [path.relative(root, file), rows.length, rows.length - invalid.length, invalid.length, `${slug || "?"} ch${chapter.chapterId ? number : "?"}`, reasons].join(
        "\t",
      ),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
