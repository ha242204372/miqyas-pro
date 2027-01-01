import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { error, withUser } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { buildPaperSet, SET_LABELS } from "@/lib/paper-sets";
import { getBranding } from "@/lib/branding";
import { formatPaperDuration, paperDurationMinutes } from "@/lib/paper-duration";

type Ctx = { params: Promise<{ id: string }> };

function stripMath(text: string | null | undefined) {
  return (text ?? "").replace(/\$([^$]+)\$/g, "$1");
}

function todayLabel() {
  const now = new Date();
  return `${String(now.getDate()).padStart(2, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${now.getFullYear()}`;
}

function cell(text: string, opts?: { bold?: boolean; fill?: string; color?: string; width?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }) {
  return new TableCell({
    width: opts?.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: opts?.align,
        children: [new TextRun({ text, bold: opts?.bold, color: opts?.color, size: 18 })],
      }),
    ],
  });
}

const noBorder = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const thinBorder = { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" };

export async function GET(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  const branding = await getBranding(auth.user.instituteId);
  const keyOnly = new URL(request.url).searchParams.get("part") === "key";
  const children: (Paragraph | Table)[] = [];
  const setCount = Math.min(4, Math.max(1, paper.setCount ?? 1));

  for (const setLabel of SET_LABELS.slice(0, setCount)) {
    const setQuestions = buildPaperSet(paper.questions ?? [], setLabel, paper.id);
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
        rows: [
          new TableRow({
            children: [
              cell("◉", { bold: true, width: 1200, align: AlignmentType.CENTER }),
              cell((branding.nameEn || paper.headerJson?.institute || "Miqyas Pro").toUpperCase(), { bold: true, align: AlignmentType.CENTER }),
              cell(`MARKS  ${paper.totalMarks}`, { bold: true, fill: "F1F5F9", align: AlignmentType.RIGHT }),
            ],
          }),
          new TableRow({
            children: [
              cell(""),
              cell(branding.address || paper.subjectName || paper.title, { align: AlignmentType.CENTER }),
              cell(`TIME  ${formatPaperDuration(paperDurationMinutes(paper.studioJson))}`, { bold: true, fill: "F1F5F9", align: AlignmentType.RIGHT }),
            ],
          }),
        ],
      }),
    );
    children.push(
      new Paragraph({
        spacing: { before: 120, after: 80 },
        children: [
          new TextRun({ text: `${paper.subjectName ?? paper.title}`, bold: true }),
          new TextRun({ text: `          ${todayLabel()}${setCount > 1 ? ` · Set ${setLabel}` : ""}`, bold: true }),
        ],
      }),
    );
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun("Name ..........................    Roll No ..............    Section ..............")],
      }),
    );

    if (!keyOnly) {
      const groups = [
        { label: "Question No. 1", instruction: "Choose the correct answer.", type: "mcq" as const },
        { label: "Question No. 2", instruction: "Write short answers to the following questions.", type: "short" as const },
        { label: "Question No. 3", instruction: "Attempt detailed questions as directed.", type: "long" as const },
      ];
      let number = 0;
      for (const group of groups) {
        const items = setQuestions.filter((q) => q.questionType === group.type);
        if (!items.length) continue;
        const marks = items[0]?.marksOverride ?? items[0]?.marks ?? 1;
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  cell(group.label, { bold: true, fill: "334155", color: "FFFFFF", width: 2200 }),
                  cell(group.instruction, { bold: true, align: AlignmentType.CENTER }),
                  cell(`${items.length} x ${marks} = ${items.length * marks}`, { bold: true, fill: "CBD5E1", align: AlignmentType.RIGHT, width: 1800 }),
                ],
              }),
            ],
          }),
        );
        for (const q of items) {
          number += 1;
          const stem =
            paper.medium === "ur" ? q.stemUr || q.stemEn : paper.medium === "ar" ? q.stemAr || q.stemEn : q.stemEn;
          children.push(
            new Paragraph({
              spacing: { before: 80 },
              children: [new TextRun({ text: `${number}.  ${stripMath(stem)}`, bold: true, size: 20 })],
            }),
          );
          if (paper.medium === "dual_en_ur" && q.stemUr) {
            children.push(new Paragraph({ bidirectional: true, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: stripMath(q.stemUr), size: 20 })] }));
          }
          if (q.questionType === "mcq") {
            const options = q.optionsEn ?? [];
            children.push(
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
                rows: [
                  new TableRow({
                    children: [0, 1, 2, 3].map((i) => cell(`(${String.fromCharCode(65 + i)}) ${stripMath(options[i] ?? "")}`, { width: 2400 })),
                  }),
                ],
              }),
            );
          }
        }
      }
    }

    const keyCells = setQuestions.map((q, index) => {
      const letter = q.correctOptionIndex === null || q.correctOptionIndex === undefined ? "—" : String.fromCharCode(65 + q.correctOptionIndex);
      return `${index + 1} ${letter}`;
    });
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [cell("Answer Key", { bold: true, fill: "334155", color: "FFFFFF" })],
          }),
        ],
      }),
    );
    for (let i = 0; i < keyCells.length; i += 15) {
      const slice = keyCells.slice(i, i + 15);
      while (slice.length < 15) slice.push("");
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: thinBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder },
          rows: [new TableRow({ children: slice.map((text) => cell(text, { bold: false })) })],
        }),
      );
    }
    children.push(new Paragraph({ text: "" }));
  }

  const doc = new Document({ sections: [{ properties: {}, children }] });
  const buffer = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paper.title.replace(/[^\w\-]+/g, "_")}${keyOnly ? "_answer_key" : ""}.docx"`,
    },
  });
}
