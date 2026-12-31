import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  Header,
  Footer,
  ImageRun,
} from "docx";
import { englishCopy, englishOptionCopies, hasEnglishOptions } from "@/lib/english-copy";
import { chapterHeaderLabel, chaptersFromQuestions } from "@/lib/paper-chapters";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";
import { validateLogoDataUrl } from "@/lib/logo-data";
import { buildPaperSet, type PaperSetLabel } from "@/lib/paper-sets";
import { FREE_WATERMARK_TEXT } from "@/lib/plans";
import type { Medium, PaperDTO, QuestionDTO } from "@/lib/types";

export type PaperDocxMode = "paper" | "key";

const PAGE = { width: 11906, height: 16838 };
const MARGIN = 720;
const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const tableBorders = {
  top: thinBorder,
  bottom: thinBorder,
  left: thinBorder,
  right: thinBorder,
  insideHorizontal: thinBorder,
  insideVertical: thinBorder,
};
const openBorders = {
  top: noBorder,
  bottom: noBorder,
  left: noBorder,
  right: noBorder,
  insideHorizontal: noBorder,
  insideVertical: noBorder,
};

function stripMath(text: string | null | undefined) {
  return (text ?? "")
    .replace(/\$\$([\s\S]+?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function todayLabel() {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
}

function isRtlMedium(medium: Medium) {
  return medium === "ur" || medium === "ar" || medium === "dual_en_ur" || medium === "dual_en_ar";
}

function secondaryLang(medium: Medium): "ur" | "ar" | null {
  if (medium === "ur" || medium === "dual_en_ur") return "ur";
  if (medium === "ar" || medium === "dual_en_ar") return "ar";
  return null;
}

function stemFor(question: QuestionDTO, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return question.stemUr || question.stemEn;
  if (lang === "ar") return question.stemAr || question.stemEn;
  return englishCopy(question.stemEn, question.stemUr) || question.stemUr || question.stemEn;
}

function optionsFor(question: QuestionDTO, lang: "en" | "ur" | "ar") {
  if (lang === "ur") return question.optionsUr || question.optionsEn;
  if (lang === "ar") return question.optionsAr || question.optionsEn;
  return hasEnglishOptions(question.optionsEn, question.optionsUr)
    ? englishOptionCopies(question.optionsEn, question.optionsUr)
    : question.optionsUr || question.optionsEn;
}

function run(text: string, opts?: { bold?: boolean; size?: number; rtl?: boolean }) {
  return new TextRun({
    text,
    bold: opts?.bold,
    size: opts?.size ?? 20,
    font: opts?.rtl ? "Noto Naskh Arabic" : "Times New Roman",
    color: "000000",
    rightToLeft: opts?.rtl,
  });
}

function para(text: string, opts?: { bold?: boolean; size?: number; rtl?: boolean; after?: number; before?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }) {
  return new Paragraph({
    bidirectional: opts?.rtl,
    alignment: opts?.align ?? (opts?.rtl ? AlignmentType.RIGHT : AlignmentType.LEFT),
    spacing: { before: opts?.before ?? 0, after: opts?.after ?? 80 },
    children: [run(text, opts)],
  });
}

function cell(text: string, opts?: { bold?: boolean; width?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; rtl?: boolean }) {
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [
      new Paragraph({
        bidirectional: opts?.rtl,
        alignment: opts?.align,
        children: [run(text, { bold: opts?.bold, size: 18, rtl: opts?.rtl })],
      }),
    ],
  });
}

function answerLetter(question: QuestionDTO) {
  if (question.correctOptionIndex === null || question.correctOptionIndex === undefined) return "—";
  return String.fromCharCode(65 + question.correctOptionIndex);
}

export function paperDocxFilename(paper: PaperDTO, mode: PaperDocxMode, setLabel: PaperSetLabel) {
  const base = paper.title.replace(/[^\w\-]+/g, "_") || "paper";
  return `${base}_Set-${setLabel}${mode === "key" ? "_answer_key" : ""}.docx`;
}

export async function renderPaperDocx(input: {
  paper: PaperDTO;
  mode: PaperDocxMode;
  setLabel: PaperSetLabel;
  medium?: Medium;
  instituteName?: string;
  instituteAddress?: string | null;
  logoData?: string | null;
  freeWatermark?: boolean;
}) {
  const medium = input.medium ?? input.paper.medium;
  const paper = { ...input.paper, medium };
  const questions = buildPaperSet(paper.questions ?? [], input.setLabel, paper.id);
  const institute = input.instituteName || paper.headerJson?.institute || "Miqyas Demo Academy";
  const address = input.instituteAddress || paper.headerJson?.address || "";
  const classLabel = paper.headerJson?.classLabel || "";
  const subjectLabel = paper.headerJson?.subjectLabel || paper.subjectName || paper.title;
  const chapters = chapterHeaderLabel(chaptersFromQuestions(questions));
  const duration = formatPaperDuration(paperDurationMinutes(paper.studioJson));
  const rtl = secondaryLang(medium);
  const children: (Paragraph | Table)[] = [];
  const logo = validateLogoDataUrl(input.logoData || paper.headerJson?.logoData);
  if (logo.ok && logo.bytes && (logo.mime === "png" || logo.mime === "jpeg")) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new ImageRun({
            data: logo.bytes,
            transformation: { width: 56, height: 56 },
            type: logo.mime === "png" ? "png" : "jpg",
          }),
        ],
      }),
    );
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: openBorders,
      rows: [
        new TableRow({
          children: [
            cell(institute.toUpperCase(), { bold: true, align: AlignmentType.CENTER }),
            cell(`MARKS  ${paper.totalMarks}`, { bold: true, align: AlignmentType.RIGHT, width: 2200 }),
          ],
        }),
        new TableRow({
          children: [
            cell(address || subjectLabel, { align: AlignmentType.CENTER }),
            cell(`TIME  ${duration}`, { bold: true, align: AlignmentType.RIGHT, width: 2200 }),
          ],
        }),
      ],
    }),
  );

  children.push(para(`${subjectLabel}${classLabel ? `  ·  Class ${classLabel}` : ""}`, { bold: true, size: 22, before: 160, align: AlignmentType.CENTER }));
  if (chapters) children.push(para(chapters, { size: 18, align: AlignmentType.CENTER }));
  children.push(
    para(`${todayLabel()}   ·   Set ${input.setLabel}   ·   ${input.mode === "key" ? "Answer Key" : "Question Paper"}`, {
      bold: true,
      align: AlignmentType.CENTER,
    }),
  );
  children.push(para("Name ..........................    Roll No ..............    Section ..............", { size: 18, after: 160 }));

  if (input.mode === "key") {
    children.push(para("Answer Key", { bold: true, size: 22, before: 80 }));
    questions.forEach((question, index) => {
      const letter = question.questionType === "mcq" ? answerLetter(question) : "";
      const keyEn = stripMath(question.answerKeyEn) || letter || "—";
      children.push(para(`${index + 1}.  ${letter ? `${letter}   ` : ""}${keyEn}`, { bold: true, size: 20 }));
      if (rtl && (question.answerKeyUr || question.answerKeyAr)) {
        children.push(para(stripMath(rtl === "ar" ? question.answerKeyAr : question.answerKeyUr), { rtl: true, size: 20 }));
      }
    });
  } else {
    const groups = [
      { label: "Question No. 1", instruction: "Choose the correct answer.", type: "mcq" as const },
      { label: "Question No. 2", instruction: "Write short answers to the following questions.", type: "short" as const },
      { label: "Question No. 3", instruction: "Attempt detailed questions as directed.", type: "long" as const },
    ];
    let number = 0;
    for (const group of groups) {
      const items = questions.filter((question) => question.questionType === group.type);
      if (!items.length) continue;
      const marks = items[0]?.marksOverride ?? items[0]?.marks ?? 1;
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: tableBorders,
          rows: [
            new TableRow({
              children: [
                cell(group.label, { bold: true, width: 2200 }),
                cell(group.instruction, { bold: true, align: AlignmentType.CENTER }),
                cell(`${items.length} x ${marks} = ${items.length * marks}`, { bold: true, align: AlignmentType.RIGHT, width: 1800 }),
              ],
            }),
          ],
        }),
      );
      for (const question of items) {
        number += 1;
        const primaryLang = medium === "ur" ? "ur" : medium === "ar" ? "ar" : "en";
        const primaryStem = stripMath(stemFor(question, primaryLang));
        const primaryRtl = primaryLang !== "en" || !englishCopy(question.stemEn, question.stemUr);
        children.push(para(`${number}.  ${primaryStem}`, { bold: true, rtl: primaryRtl, before: 120 }));
        if ((medium === "dual_en_ur" || medium === "dual_en_ar") && rtl) {
          const secondary = stripMath(stemFor(question, rtl));
          if (secondary && secondary !== primaryStem) {
            children.push(para(secondary, { rtl: true }));
          }
        }
        if (question.questionType === "mcq") {
          const options = optionsFor(question, primaryLang) ?? [];
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: openBorders,
              rows: [
                new TableRow({
                  children: [0, 1, 2, 3].map((index) =>
                    cell(`(${String.fromCharCode(65 + index)}) ${stripMath(options[index] ?? "")}`, {
                      width: 2400,
                      rtl: primaryRtl,
                      align: primaryRtl ? AlignmentType.RIGHT : AlignmentType.LEFT,
                    }),
                  ),
                }),
              ],
            }),
          );
          if ((medium === "dual_en_ur" || medium === "dual_en_ar") && rtl) {
            const secondaryOptions = optionsFor(question, rtl) ?? [];
            if (
              hasEnglishOptions(question.optionsEn, question.optionsUr) &&
              secondaryOptions.some((option, index) => option && option !== (question.optionsEn ?? [])[index])
            ) {
              children.push(
                new Table({
                  width: { size: 100, type: WidthType.PERCENTAGE },
                  borders: openBorders,
                  rows: [
                    new TableRow({
                      children: [0, 1, 2, 3].map((index) =>
                        cell(`(${String.fromCharCode(65 + index)}) ${stripMath(secondaryOptions[index] ?? "")}`, {
                          width: 2400,
                          rtl: true,
                          align: AlignmentType.RIGHT,
                        }),
                      ),
                    }),
                  ],
                }),
              );
            }
          }
        }
      }
    }
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: "Times New Roman", size: 20, color: "000000" },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: PAGE,
            margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
          },
        },
        headers: {
          default: new Header({
            children: [para(`${institute}  ·  ${paper.title}`, { size: 16, align: AlignmentType.CENTER, after: 0 })],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  run("Page ", { size: 16 }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, font: "Times New Roman", color: "000000" }),
                ],
              }),
              ...(input.freeWatermark
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [new TextRun({ text: FREE_WATERMARK_TEXT, size: 16, font: "Times New Roman", color: "B0B4BA" })],
                    }),
                  ]
                : []),
            ],
          }),
        },
        children,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}

export function isDocxZip(bytes: Uint8Array) {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export { isRtlMedium };
