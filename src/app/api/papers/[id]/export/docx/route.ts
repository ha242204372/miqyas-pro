import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { error, withUser } from "@/lib/http";
import { getPaperById } from "@/lib/papers";
import { buildPaperSet, SET_LABELS } from "@/lib/paper-sets";
import { getBranding } from "@/lib/branding";

type Ctx = { params: Promise<{ id: string }> };

function stripMath(text: string | null | undefined) {
  return (text ?? "").replace(/\$([^$]+)\$/g, "$1");
}

export async function GET(request: Request, ctx: Ctx) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const paper = await getPaperById(id, auth.user.instituteId);
  if (!paper) return error("Paper not found", 404);
  const branding = await getBranding(auth.user.instituteId);
  const keyOnly = new URL(request.url).searchParams.get("part") === "key";

  const rtl = paper.medium === "ur" || paper.medium === "ar";
  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: branding.nameEn || paper.headerJson?.institute || "Miqyas Pro", bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: paper.title, bold: true, size: 28 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun(
          `${paper.curriculumName ?? ""} · ${paper.subjectName ?? ""} · ${paper.totalMarks} marks`,
        ),
      ],
    }),
    new Paragraph({ text: "" }),
  ];

  const setCount = Math.min(4, Math.max(1, paper.setCount ?? 1));
  for (const setLabel of SET_LABELS.slice(0, setCount)) {
    const setQuestions = buildPaperSet(paper.questions ?? [], setLabel, paper.id);
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text: `Set ${setLabel}`, bold: true })],
      }),
    );
    if (!keyOnly) setQuestions.forEach((q, index) => {
    const stem =
      paper.medium === "ur"
        ? q.stemUr || q.stemEn
        : paper.medium === "ar"
          ? q.stemAr || q.stemEn
          : q.stemEn;
    children.push(
      new Paragraph({
        bidirectional: rtl,
        spacing: { before: 200 },
        children: [
          new TextRun({ text: `Q${index + 1}. `, bold: true }),
          new TextRun(stripMath(stem)),
          new TextRun({ text: `  [${q.marksOverride ?? q.marks}]`, italics: true }),
        ],
      }),
    );
    if (paper.medium === "dual_en_ur" && q.stemUr) {
      children.push(
        new Paragraph({
          bidirectional: true,
          children: [new TextRun(stripMath(q.stemUr))],
        }),
      );
    }
    if (paper.medium === "dual_en_ar" && q.stemAr) {
      children.push(
        new Paragraph({
          bidirectional: true,
          children: [new TextRun(stripMath(q.stemAr))],
        }),
      );
    }
    const options =
      paper.medium === "ur"
        ? q.optionsUr || q.optionsEn
        : paper.medium === "ar"
          ? q.optionsAr || q.optionsEn
          : q.optionsEn;
    (options ?? []).forEach((opt, i) => {
      const labels = rtl
        ? paper.medium === "ar"
          ? ["أ", "ب", "ج", "د"]
          : ["الف", "ب", "ج", "د"]
        : ["A", "B", "C", "D"];
      children.push(
        new Paragraph({
          bidirectional: rtl,
          indent: { left: 400 },
          children: [new TextRun(`${labels[i] ?? i + 1}) ${stripMath(opt)}`)],
        }),
      );
    });
    if (paper.showAnswerKey) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Answer: ${stripMath(q.answerKeyEn) || String.fromCharCode(65 + (q.correctOptionIndex ?? 0))}`,
              italics: true,
              color: "047857",
            }),
          ],
        }),
      );
    }
    });
    children.push(new Paragraph({ text: "" }));
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text: `Answer Key · Set ${setLabel}`, bold: true })],
      }),
    );
    setQuestions.forEach((q, index) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun(
              `${index + 1}. ${stripMath(q.answerKeyEn) || String.fromCharCode(65 + (q.correctOptionIndex ?? 0))}`,
            ),
          ],
        }),
      );
    });
    if (paper.showRubric) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          children: [new TextRun({ text: `Marking Rubric · Set ${setLabel}`, bold: true })],
        }),
      );
      setQuestions.forEach((q, index) => {
        children.push(
          new Paragraph({
            children: [
              new TextRun(
                `Q${index + 1} · ${q.chapterName ?? "General"} · ${q.marksOverride ?? q.marks} marks`,
              ),
            ],
          }),
        );
      });
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });
  const buffer = await Packer.toBuffer(doc);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paper.title.replace(/[^\w\-]+/g, "_")}${keyOnly ? "_answer_key" : ""}.docx"`,
    },
  });
}
