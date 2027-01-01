import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { error, rejectBadUuid } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { buildPaperSet, SET_LABELS } from "@/lib/paper-sets";
import { getBranding } from "@/lib/branding";

type Ctx = { params: Promise<{ id: string }> };

function stripMath(text: string | null | undefined) {
  return (text ?? "").replace(/\$([^$]+)\$/g, "$1");
}

export async function GET(_request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const badId = rejectBadUuid(id);
  if (badId) return badId;
  const paper = await getPaperById(id);
  if (!paper) return error("Paper not found", 404);
  const branding = await getBranding();
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: branding.nameEn, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: paper.title, bold: true })],
    }),
  ];
  const setCount = Math.min(4, Math.max(1, paper.setCount ?? 1));
  for (const setLabel of SET_LABELS.slice(0, setCount)) {
    const setQuestions = buildPaperSet(paper.questions ?? [], setLabel, paper.id);
    children.push(new Paragraph({ children: [new TextRun({ text: `Set ${setLabel}`, bold: true })] }));
    setQuestions.forEach((q, index) => {
      children.push(new Paragraph({ text: `Q${index + 1}. ${stripMath(q.stemEn)}` }));
    });
    children.push(new Paragraph({ children: [new TextRun({ text: `Answer Key · Set ${setLabel}`, bold: true })] }));
    setQuestions.forEach((q, index) => {
      children.push(
        new Paragraph({
          text: `${index + 1}. ${stripMath(q.answerKeyEn) || String.fromCharCode(65 + (q.correctOptionIndex ?? 0))}`,
        }),
      );
    });
  }
  const doc = new Document({ sections: [{ properties: {}, children }] });
  const buffer = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paper.title.replace(/[^\w\-]+/g, "_")}.docx"`,
    },
  });
}
