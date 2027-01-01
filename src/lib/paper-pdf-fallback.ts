import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { chapterHeaderLabel, chaptersFromQuestions } from "./paper-chapters";
import { formatPaperDuration, paperDurationMinutes } from "./paper-duration";
import { resolveExportLogo } from "./export-logo";
import { buildPaperSet, type PaperSetLabel } from "./paper-sets";
import { FREE_WATERMARK_TEXT } from "./plans";
import type { PaperDTO, QuestionDTO } from "./types";
import { englishCopy, hasEnglishOptions } from "./english-copy";
import { hasArabicScript, shapeUrdu } from "./urdu-pdf";

type PreviewQuestion = QuestionDTO & { marksOverride?: number | null };

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 32;

function plain(text: string | null | undefined) {
  return (text ?? "")
    .replace(/\$\$([\s\S]+?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\mathrm\{([^}]+)\}/g, "$1")
    .replace(/\\,/g, " ")
    .replace(/\\ /g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= width) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function answerLetter(q: PreviewQuestion) {
  if (q.correctOptionIndex === null || q.correctOptionIndex === undefined) return "-";
  return String.fromCharCode(65 + q.correctOptionIndex);
}

async function readFirstFont(candidates: string[]) {
  for (const candidate of candidates) {
    const bytes = await readFile(candidate).catch(() => null);
    if (bytes) return bytes;
  }
  return null;
}

async function loadFonts(pdf: PDFDocument) {
  pdf.registerFontkit(fontkit);
  const windowsFonts = process.env.WINDIR ? path.join(process.env.WINDIR, "Fonts") : "C:\\Windows\\Fonts";
  const latinBytes = await readFirstFont([
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    path.join(windowsFonts, "arial.ttf"),
    path.join(windowsFonts, "tahoma.ttf"),
  ]);
  const urduBytes = await readFirstFont([
    path.join(process.cwd(), "src", "fonts", "NotoNaskhArabic-Regular.ttf"),
    "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoNastaliqUrdu-Regular.ttf",
    path.join(windowsFonts, "NotoNaskhArabic-Regular.ttf"),
    path.join(windowsFonts, "NotoNastaliqUrdu-Regular.ttf"),
    path.join(windowsFonts, "tahoma.ttf"),
    path.join(windowsFonts, "arial.ttf"),
  ]);
  const latin = latinBytes ? await pdf.embedFont(latinBytes, { subset: true }) : await pdf.embedFont("Helvetica");
  const urdu = urduBytes ? await pdf.embedFont(urduBytes, { subset: true }) : null;
  return { latin, urdu };
}

async function embedLogo(pdf: PDFDocument, logoData: string | null | undefined) {
  const logo = await resolveExportLogo(logoData);
  if (!logo) return null;
  try {
    if (logo.mime === "png") return await pdf.embedPng(logo.bytes);
    return await pdf.embedJpg(logo.bytes);
  } catch {
    return null;
  }
}

function drawFreeWatermark(page: ReturnType<PDFDocument["addPage"]>, font: PDFFont) {
  const label = FREE_WATERMARK_TEXT;
  const size = 22;
  const width = font.widthOfTextAtSize(label, size);
  page.drawText(label, {
    x: (PAGE.width - width) / 2,
    y: PAGE.height / 2,
    size,
    font,
    color: rgb(0.78, 0.8, 0.84),
    rotate: degrees(28),
    opacity: 0.35,
  });
  const footer = label;
  const footerSize = 8;
  page.drawText(footer, {
    x: (PAGE.width - font.widthOfTextAtSize(footer, footerSize)) / 2,
    y: 16,
    size: footerSize,
    font,
    color: rgb(0.62, 0.65, 0.7),
  });
}

export async function renderPaperPdfFallback(input: {
  paper: PaperDTO;
  mode: "paper" | "key";
  setLabel: PaperSetLabel;
  instituteName: string;
  instituteAddress?: string | null;
  logoData?: string | null;
  freeWatermark?: boolean;
}) {
  const pdf = await PDFDocument.create();
  const fonts = await loadFonts(pdf);
  const logo = await embedLogo(pdf, input.logoData || input.paper.headerJson?.logoData);
  const questions = buildPaperSet(input.paper.questions ?? [], input.setLabel, input.paper.id) as PreviewQuestion[];
  const duration = formatPaperDuration(paperDurationMinutes(input.paper.studioJson));
  const classLabel = input.paper.headerJson?.classLabel || "";
  const subjectLabel = input.paper.headerJson?.subjectLabel || input.paper.subjectName || "";
  const classSubject = [classLabel, subjectLabel ? `(${subjectLabel})` : ""].filter(Boolean).join(" ") || input.paper.title;

  let page = pdf.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - MARGIN;
  if (input.freeWatermark) drawFreeWatermark(page, fonts.latin);

  const ensure = (needed: number) => {
    if (y - needed > MARGIN) return;
    page = pdf.addPage([PAGE.width, PAGE.height]);
    y = PAGE.height - MARGIN;
    if (input.freeWatermark) drawFreeWatermark(page, fonts.latin);
  };

  const draw = (text: string, x: number, size: number, font: PDFFont, color = rgb(0.06, 0.09, 0.16)) => {
    page.drawText(text, { x, y: y - size, size, font, color });
  };

  const drawUrdu = (text: string, right: number, size: number) => {
    if (!fonts.urdu) return;
    const shaped = shapeUrdu(plain(text));
    try {
      const width = fonts.urdu.widthOfTextAtSize(shaped, size);
      page.drawText(shaped, { x: right - width, y: y - size, size, font: fonts.urdu, color: rgb(0.06, 0.09, 0.16) });
    } catch {
      try {
        const fallback = plain(text);
        const width = fonts.urdu.widthOfTextAtSize(fallback, size);
        page.drawText(fallback, { x: right - width, y: y - size, size, font: fonts.urdu, color: rgb(0.06, 0.09, 0.16) });
      } catch {
        return;
      }
    }
  };

  // Header — same 64px logo column, centered name/address, and right-side marks as PaperPreview.
  const logoSize = 64;
  const headerTop = y;
  if (logo) {
    page.drawImage(logo, { x: MARGIN, y: headerTop - logoSize, width: logoSize, height: logoSize });
  }
  const institute = input.instituteName.toUpperCase();
  const address = input.instituteAddress || input.paper.title;
  const nameWidth = fonts.latin.widthOfTextAtSize(institute, 14);
  const addressWidth = fonts.latin.widthOfTextAtSize(address, 9);
  page.drawText(institute, {
    x: (PAGE.width - nameWidth) / 2,
    y: headerTop - 26,
    size: 14,
    font: fonts.latin,
    color: rgb(0.06, 0.09, 0.16),
  });
  page.drawText(address, {
    x: (PAGE.width - addressWidth) / 2,
    y: headerTop - 42,
    size: 9,
    font: fonts.latin,
    color: rgb(0.28, 0.33, 0.4),
  });
  const marks = `MARKS  ${input.paper.totalMarks}`;
  const time = `TIME  ${duration}`;
  page.drawText(marks, { x: PAGE.width - MARGIN - fonts.latin.widthOfTextAtSize(marks, 10), y: headerTop - 22, size: 10, font: fonts.latin });
  page.drawText(time, { x: PAGE.width - MARGIN - fonts.latin.widthOfTextAtSize(time, 10), y: headerTop - 40, size: 10, font: fonts.latin });
  y = headerTop - logoSize - 8;
  page.drawRectangle({ x: MARGIN, y: y - 18, width: PAGE.width - MARGIN * 2, height: 20, borderColor: rgb(0.12, 0.16, 0.23), borderWidth: 1 });
  page.drawText(classSubject, { x: MARGIN + 8, y: y - 14, size: 10, font: fonts.latin, color: rgb(0.06, 0.09, 0.16) });
  const date = new Date();
  const dateLabel = `${String(date.getDate()).padStart(2, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${date.getFullYear()}${(input.paper.setCount ?? 1) > 1 ? `  Set ${input.setLabel}` : ""}`;
  const dateWidth = fonts.latin.widthOfTextAtSize(dateLabel, 9);
  page.drawRectangle({ x: PAGE.width - MARGIN - 16 - dateWidth, y: y - 16, width: dateWidth + 12, height: 14, color: rgb(0.2, 0.25, 0.33) });
  page.drawText(dateLabel, { x: PAGE.width - MARGIN - 10 - dateWidth, y: y - 13, size: 9, font: fonts.latin, color: rgb(1, 1, 1) });
  y -= 28;
  const chapterLabel = chapterHeaderLabel(chaptersFromQuestions(questions));
  if (chapterLabel) {
    const chapterLines = wrap(chapterLabel, fonts.latin, 8, PAGE.width - MARGIN * 2);
    for (const line of chapterLines.slice(0, 4)) {
      draw(line, MARGIN, 8, fonts.latin, rgb(0.2, 0.25, 0.33));
      y -= 11;
    }
  }
  draw("Name ..........................    Roll No ..............    Section ..............", MARGIN, 9, fonts.latin);
  y -= 18;

  const sections = [
    { number: 1, type: "mcq" as const, instruction: "Choose the correct answer.", items: questions.filter((q) => q.questionType === "mcq") },
    { number: 2, type: "short" as const, instruction: "Write short answers to the following questions.", items: questions.filter((q) => q.questionType === "short") },
    { number: 3, type: "long" as const, instruction: "Attempt detailed questions as directed.", items: questions.filter((q) => q.questionType === "long") },
  ].filter((section) => section.items.length);

  let running = 0;
  const drawBanner = (number: number, instruction: string, count: number, marksEach: number) => {
    ensure(22);
    page.drawRectangle({ x: MARGIN, y: y - 14, width: 78, height: 14, color: rgb(0.2, 0.25, 0.33) });
    page.drawText(`Question No. ${number}`, { x: MARGIN + 4, y: y - 11, size: 8, font: fonts.latin, color: rgb(1, 1, 1) });
    page.drawText(instruction, { x: MARGIN + 88, y: y - 11, size: 8, font: fonts.latin });
    const tally = `${count} x ${marksEach} = ${count * marksEach}`;
    page.drawText(tally, { x: PAGE.width - MARGIN - fonts.latin.widthOfTextAtSize(tally, 8), y: y - 11, size: 8, font: fonts.latin });
    y -= 20;
  };

  if (input.mode === "key") {
    drawBanner(1, "Answer Key", questions.length, 1);
    questions.forEach((q, index) => {
      ensure(14);
      draw(`${index + 1}  ${answerLetter(q)}   ${plain(q.answerKeyEn) || "-"}`, MARGIN, 9, fonts.latin);
      y -= 12;
    });
  } else {
    for (const section of sections) {
      const marksEach = section.items[0]?.marksOverride ?? section.items[0]?.marks ?? 1;
      drawBanner(section.number, section.instruction, section.items.length, marksEach);
      for (const q of section.items) {
        running += 1;
        const englishStem = englishCopy(q.stemEn, q.stemUr);
        const stem = plain(englishStem || q.stemUr || q.stemEn);
        const lines = englishStem ? wrap(`${running}. ${stem}`, fonts.latin, 9, PAGE.width - MARGIN * 2 - 8) : [];
        const urdu =
          input.paper.medium === "dual_en_ur" || input.paper.medium === "ur" || !englishStem ? plain(q.stemUr || (!englishStem ? stem : "")) : "";
        const optionLines = section.type === "mcq" ? 1 : 2;
        ensure(lines.length * 12 + (urdu ? 16 : 0) + optionLines * 12 + 8);
        if (!englishStem) {
          draw(`${running}.`, MARGIN, 9, fonts.latin);
          y -= 12;
        }
        for (const line of lines) {
          draw(line, MARGIN, 9, fonts.latin);
          y -= 12;
        }
        if (urdu && hasArabicScript(urdu)) {
          drawUrdu(urdu, PAGE.width - MARGIN, 9);
          y -= 14;
        }
        if (section.type === "mcq") {
          const options = hasEnglishOptions(q.optionsEn, q.optionsUr) ? (q.optionsEn ?? []) : (q.optionsUr ?? []);
          const col = (PAGE.width - MARGIN * 2) / 4;
          options.slice(0, 4).forEach((opt, i) => {
            const label = `(${String.fromCharCode(65 + i)}) ${plain(opt)}`;
            page.drawText(label.slice(0, 42), { x: MARGIN + i * col, y: y - 9, size: 8, font: fonts.latin });
          });
          y -= 14;
        } else {
          page.drawLine({ start: { x: MARGIN, y: y - 8 }, end: { x: PAGE.width - MARGIN, y: y - 8 }, thickness: 0.4, color: rgb(0.6, 0.64, 0.7) });
          y -= 16;
        }
      }
    }
    if (input.mode === "paper" && input.paper.showOmrSheet && questions.some((q) => q.questionType === "mcq")) {
      const mcqs = questions.filter((q) => q.questionType === "mcq");
      page = pdf.addPage([PAGE.width, PAGE.height]);
      y = PAGE.height - MARGIN;
      if (input.freeWatermark) drawFreeWatermark(page, fonts.latin);
      draw("OMR BUBBLE SHEET", MARGIN, 14, fonts.latin);
      y -= 22;
      draw("Shade one bubble for each MCQ.", MARGIN, 9, fonts.latin);
      y -= 18;
      mcqs.forEach((_, index) => {
        ensure(16);
        const label = `${index + 1}.`;
        draw(label, MARGIN, 9, fonts.latin);
        ["A", "B", "C", "D"].forEach((letter, bubble) => {
          const x = MARGIN + 28 + bubble * 22;
          page.drawCircle({ x: x + 6, y: y - 8, size: 6, borderColor: rgb(0.1, 0.12, 0.16), borderWidth: 0.8 });
          page.drawText(letter, { x: x + 3.2, y: y - 11, size: 7, font: fonts.latin });
        });
        y -= 16;
      });
    }
  }

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
