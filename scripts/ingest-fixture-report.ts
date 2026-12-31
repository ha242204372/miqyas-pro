import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { matchChapter, subjectSlugFromHeader } from "../src/lib/chapter-match";
import { rowIsInvalid, validatePdfMcqRow, type PdfMcqRow } from "../src/lib/pdf-mcq";
import { extractPdfMcqText } from "../src/lib/pdf-mcq-extract";
import { parseMcqLines } from "../src/lib/pdf-mcq";
import { pythonCommand } from "../src/lib/python-bin";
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

function questionNumber(row: PdfMcqRow) {
  const match = row.localId.match(/pdf-(\d+)-/);
  return match ? Number(match[1]) : 0;
}

function independentFailures(pdfPath: string, rows: PdfMcqRow[]) {
  const payload = {
    questions: rows.map((row) => ({
      number: questionNumber(row),
      stemEn: row.stemEn,
      stemUr: row.stemUr,
      optionsEn: row.optionsEn,
      optionsUr: row.optionsUr,
      answer: row.correctOptionIndex === null ? "" : "ABCD"[row.correctOptionIndex] ?? "",
    })),
  };
  const result = spawnSync(pythonCommand(), [path.join("scripts", "ingest-independent-check.py"), pdfPath], {
    encoding: "utf8",
    input: JSON.stringify(payload),
    maxBuffer: 20 * 1024 * 1024,
  });
  if (result.status !== 0) {
    return [{ number: 0, reasons: [result.stderr || "independent check failed"] }];
  }
  const parsed = JSON.parse(result.stdout) as { failures: { number: number; reasons: string[] }[] };
  return parsed.failures;
}

async function main() {
  const files = walk(root);
  console.log(["file", "parsed", "valid", "flagged", "valid_failed_independent", "chapter", "reason_breakdown"].join("\t"));
  for (const file of files) {
    const buffer = readFileSync(file);
    let rows: PdfMcqRow[] = [];
    let header = "";
    try {
      const extracted = await extractPdfMcqText(buffer);
      header = extracted.text;
      rows = extracted.questions?.length ? extracted.questions : parseMcqLines(extracted.lines);
    } catch (error) {
      console.log([path.relative(root, file), 0, 0, 0, 0, "", error instanceof Error ? error.message : "parse failed"].join("\t"));
      continue;
    }
    const invalid = rows
      .map((row) => {
        const errors = validatePdfMcqRow(row);
        const reasons = [...row.reviewReasons, ...Object.values(errors)].filter(Boolean);
        return { row, invalid: row.needsReview || rowIsInvalid(errors), reasons };
      })
      .filter((item) => item.invalid);
    const validRows = rows.filter((row) => !invalid.some((item) => item.row.localId === row.localId));
    const failures = independentFailures(file, rows);
    const failedNumbers = new Set(failures.map((item) => item.number));
    const validFailed = validRows.filter((row) => failedNumbers.has(questionNumber(row)));
    const slug = subjectSlugFromHeader(header) ?? "";
    const number = chapterNumber(file);
    const chapter = matchChapter({
      filename: path.basename(file),
      headerText: header,
      chapters: number
        ? [{ id: `ch-${number}`, slug: `chapter-${number}`, nameEn: `Chapter ${number}`, sortOrder: number }]
        : [],
    });
    const reasonCounts = new Map<string, number>();
    for (const item of invalid) {
      const text = item.reasons.join(" ");
      const bucket = /Urdu text could not be paired|Urdu stem is not paired|Urdu options are not paired/.test(text)
        ? "UR unpaired"
        : /stem contains option text|cut fragment|not the full text of its cell|option cell is empty/.test(text)
          ? "option boundary"
          : /dangling symbol|numerals or signs|not fully accounted|not in the question region/.test(text)
            ? "strict check"
            : /independent check failed \(English/.test(text)
              ? "EN not in region"
              : /must be unique/.test(text)
                ? "identical options"
                : /incomplete|partly filled|empty/.test(text)
                  ? "incomplete"
                  : /superscript or fraction|inline expression/.test(text)
                    ? "lost math"
                    : "other";
      reasonCounts.set(bucket, (reasonCounts.get(bucket) ?? 0) + 1);
    }
    const reasons = [...reasonCounts.entries()].map(([name, count]) => `${name} ${count}`).join(" | ");
    console.log(
      [
        path.relative(root, file),
        rows.length,
        validRows.length,
        invalid.length,
        validFailed.length,
        `${slug || "?"} ch${chapter.chapterId ? number : "?"}`,
        reasons,
      ].join("\t"),
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
