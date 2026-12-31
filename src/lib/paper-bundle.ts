import { createHash } from "node:crypto";
import { strToU8, unzipSync, zipSync } from "fflate";
import { chapterHeaderLabel, chaptersFromQuestions } from "@/lib/paper-chapters";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";
import { renderPaperPdfBytes } from "@/lib/paper-export";
import { SET_LABELS, type PaperSetLabel } from "@/lib/paper-sets";
import type { PaperDTO } from "@/lib/types";

export const BUNDLE_PAPER_FILES = SET_LABELS.map((label) => `Set-${label}-Question-Paper.pdf`);
export const BUNDLE_KEY_FILES = SET_LABELS.map((label) => `Set-${label}-Answer-Key.pdf`);
export const BUNDLE_SUMMARY_FILE = "Bundle-Summary.txt";

function checksum(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex").slice(0, 16);
}

export function bundleFilename(paper: PaperDTO) {
  return `${(paper.title || "paper").replace(/[^\w\-]+/g, "_")}_Sets-A-D_bundle.zip`;
}

export async function renderPaperBundle(input: {
  paper: PaperDTO;
  origin: string;
  instituteName: string;
  instituteAddress?: string | null;
  logoData?: string | null;
  includeOmr?: boolean;
  freeWatermark?: boolean;
}) {
  const includeOmr =
    (input.includeOmr ?? input.paper.showOmrSheet) &&
    (input.paper.questions ?? []).some((question) => question.questionType === "mcq");
  const files: Record<string, Uint8Array> = {};
  const summary: string[] = [
    "Miqyas Pro Full Bundle",
    `Title: ${input.paper.title}`,
    `Subject: ${input.paper.subjectName || input.paper.headerJson?.subjectLabel || "—"}`,
    `Class: ${input.paper.headerJson?.classLabel || "—"}`,
    `Institute: ${input.instituteName}`,
    `Medium: ${input.paper.medium}`,
    `Marks: ${input.paper.totalMarks}`,
    `Time: ${formatPaperDuration(paperDurationMinutes(input.paper.studioJson))}`,
    `Questions: ${(input.paper.questions ?? []).length}`,
    `MCQs: ${(input.paper.questions ?? []).filter((question) => question.questionType === "mcq").length}`,
    `Short: ${(input.paper.questions ?? []).filter((question) => question.questionType === "short").length}`,
    `Long: ${(input.paper.questions ?? []).filter((question) => question.questionType === "long").length}`,
    `Chapters: ${chapterHeaderLabel(chaptersFromQuestions(input.paper.questions ?? [])) || "—"}`,
    `OMR on question papers: ${includeOmr ? "yes" : "no"}`,
    "OMR on answer keys: never",
    "",
    "Files:",
  ];

  for (const setLabel of SET_LABELS) {
    const paperBytes = await renderPaperPdfBytes({
      paper: { ...input.paper, setCount: 4, showOmrSheet: includeOmr },
      mode: "paper",
      setLabel,
      origin: input.origin,
      instituteName: input.instituteName,
      instituteAddress: input.instituteAddress,
      logoData: input.logoData || input.paper.headerJson?.logoData,
      freeWatermark: input.freeWatermark,
      preferFallback: true,
    });
    const keyBytes = await renderPaperPdfBytes({
      paper: { ...input.paper, setCount: 4, showOmrSheet: false },
      mode: "key",
      setLabel,
      origin: input.origin,
      instituteName: input.instituteName,
      instituteAddress: input.instituteAddress,
      logoData: input.logoData || input.paper.headerJson?.logoData,
      freeWatermark: input.freeWatermark,
      preferFallback: true,
    });
    const paperName = `Set-${setLabel}-Question-Paper.pdf`;
    const keyName = `Set-${setLabel}-Answer-Key.pdf`;
    files[paperName] = paperBytes;
    files[keyName] = keyBytes;
    summary.push(`${paperName}  sha256:${checksum(paperBytes)}  bytes:${paperBytes.length}`);
    summary.push(`${keyName}  sha256:${checksum(keyBytes)}  bytes:${keyBytes.length}`);
  }

  files[BUNDLE_SUMMARY_FILE] = strToU8(`${summary.join("\n")}\n`);
  const zipped = zipSync(files, { level: 6 });
  return Buffer.from(zipped);
}

export function listBundleEntries(bytes: Uint8Array) {
  return Object.keys(unzipSync(bytes)).sort();
}

export function readBundleFile(bytes: Uint8Array, name: string) {
  const files = unzipSync(bytes);
  return files[name] ?? null;
}

export function isZip(bytes: Uint8Array) {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export type { PaperSetLabel };
