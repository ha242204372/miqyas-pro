import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatDisplayDate } from "@/lib/academic-dates";
import { renderCertificateCitation, templateAward, type CertificateStudio } from "@/lib/certificates";
import type { CertificateRecipient } from "@/lib/certificate-csv";
import { prepareDateSheetRows, type DateSheetInput } from "@/lib/date-sheet";
import type { RevisionPlan } from "@/lib/revision-planner";
import type { SyllabusPlan } from "@/lib/syllabus-planner";
import { hasArabicScript, shapeUrdu } from "@/lib/urdu-pdf";

const A4 = { width: 595.28, height: 841.89 };
const A4L = { width: 841.89, height: 595.28 };
const INK = rgb(0.05, 0.07, 0.12);
const MARGIN = 36;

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
  ]);
  const urduBytes = await readFirstFont([
    path.join(process.cwd(), "src", "fonts", "NotoNaskhArabic-Regular.ttf"),
    "/usr/share/fonts/truetype/noto/NotoNaskhArabic-Regular.ttf",
    path.join(windowsFonts, "tahoma.ttf"),
  ]);
  const latin = latinBytes ? await pdf.embedFont(latinBytes, { subset: true }) : await pdf.embedFont("Helvetica");
  const urdu = urduBytes ? await pdf.embedFont(urduBytes, { subset: true }) : latin;
  return { latin, urdu };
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

function drawText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  size: number,
  fonts: { latin: PDFFont; urdu: PDFFont },
  options?: { align?: "left" | "center" | "right"; width?: number },
) {
  const arabic = hasArabicScript(text);
  const font = arabic ? fonts.urdu : fonts.latin;
  const value = arabic ? shapeUrdu(text) : text;
  const width = options?.width ?? page.getWidth() - MARGIN * 2;
  let drawX = x;
  const textWidth = font.widthOfTextAtSize(value, size);
  if (options?.align === "center") drawX = x + Math.max(0, (width - textWidth) / 2);
  if (options?.align === "right") drawX = x + Math.max(0, width - textWidth);
  page.drawText(value, { x: drawX, y, size, font, color: INK });
}

function newPage(pdf: PDFDocument, landscape = false) {
  return pdf.addPage(landscape ? [A4L.width, A4L.height] : [A4.width, A4.height]);
}

export async function renderSyllabusPdfFallback(plan: SyllabusPlan, meta: { school: string; subject: string; classLabel: string }) {
  const pdf = await PDFDocument.create();
  const fonts = await loadFonts(pdf);
  let page = newPage(pdf);
  let y = page.getHeight() - MARGIN;
  const width = page.getWidth() - MARGIN * 2;

  const heading = (text: string, size = 12) => {
    drawText(page, text, MARGIN, y, size, fonts, { align: "center", width });
    y -= size + 8;
  };

  heading(meta.school || "Miqyas Demo Academy", 14);
  heading("SYLLABUS PLAN", 16);
  heading(`${meta.classLabel} · ${meta.subject}`, 11);
  heading(`${plan.totalWeeks} weeks · ${plan.weeklyLectures} lectures / week · start ${formatDisplayDate(plan.startDate)}`, 10);
  y -= 6;

  for (const week of plan.weeks) {
    if (y < 70) {
      page = newPage(pdf);
      y = page.getHeight() - MARGIN;
    }
    const line = `Week ${week.week}  ${formatDisplayDate(week.startDate)}  ${week.title}  [${week.status}]`;
    for (const part of wrap(line, fonts.latin, 9, width)) {
      page.drawText(part, { x: MARGIN, y, size: 9, font: fonts.latin, color: INK });
      y -= 12;
    }
    if (week.chapters.length) {
      const chapters = week.chapters.map((chapter) => chapter.nameEn).join(", ");
      for (const part of wrap(chapters, fonts.latin, 8, width - 12)) {
        page.drawText(part, { x: MARGIN + 12, y, size: 8, font: fonts.latin, color: INK });
        y -= 11;
      }
    }
    y -= 4;
  }

  return Buffer.from(await pdf.save());
}

export async function renderDateSheetPdfFallback(sheet: DateSheetInput) {
  const pdf = await PDFDocument.create();
  const fonts = await loadFonts(pdf);
  const page = newPage(pdf);
  const width = page.getWidth() - MARGIN * 2;
  let y = page.getHeight() - MARGIN;
  const rows = prepareDateSheetRows(sheet.rows);

  drawText(page, sheet.schoolName, MARGIN, y, 14, fonts, { align: "center", width });
  y -= 18;
  drawText(page, sheet.examTitle, MARGIN, y, 13, fonts, { align: "center", width });
  y -= 16;
  if (sheet.medium !== "en") {
    drawText(page, "تاریخ نامہ امتحان", MARGIN, y, 12, fonts, { align: "center", width });
    y -= 16;
  }
  drawText(
    page,
    `${sheet.board} · ${sheet.classLabel} · ${sheet.city} · ${sheet.shift} Shift`,
    MARGIN,
    y,
    10,
    fonts,
    { align: "center", width },
  );
  y -= 22;

  const cols = [110, 90, 80, 70, 45, 90];
  const headers = ["Subject", "Date", "Day", "Time", "Marks", "Room"];
  let x = MARGIN;
  headers.forEach((header, i) => {
    page.drawText(header, { x, y, size: 9, font: fonts.latin, color: INK });
    x += cols[i];
  });
  y -= 8;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + width, y }, thickness: 1, color: INK });
  y -= 14;

  for (const row of rows) {
    const values = [
      row.subject,
      row.displayDate,
      sheet.medium === "ur" ? row.dayUr : row.dayEn,
      `${row.startTime}–${row.endTime}`,
      String(row.marks),
      row.room,
    ];
    x = MARGIN;
    values.forEach((value, i) => {
      drawText(page, value, x, y, 8, fonts);
      x += cols[i];
    });
    y -= 16;
  }

  y -= 12;
  page.drawText("Instructions", { x: MARGIN, y, size: 10, font: fonts.latin, color: INK });
  y -= 14;
  const notes =
    sheet.medium === "ur"
      ? ["امیدوار وقت سے پہلے پہنچیں۔", "موبائل فون ممنوع ہے۔"]
      : ["Candidates must report 30 minutes early.", "Mobile phones are not allowed."];
  for (const note of notes) {
    drawText(page, note, MARGIN, y, 9, fonts);
    y -= 13;
  }

  return Buffer.from(await pdf.save());
}

export async function renderRevisionPdfFallback(plan: RevisionPlan, meta: { school: string; subject: string; classLabel: string }) {
  const pdf = await PDFDocument.create();
  const fonts = await loadFonts(pdf);
  let page = newPage(pdf);
  let y = page.getHeight() - MARGIN;
  const width = page.getWidth() - MARGIN * 2;

  drawText(page, meta.school || "Miqyas Demo Academy", MARGIN, y, 14, fonts, { align: "center", width });
  y -= 18;
  drawText(page, "REVISION SCHEDULE", MARGIN, y, 16, fonts, { align: "center", width });
  y -= 16;
  drawText(
    page,
    `${meta.classLabel} · ${meta.subject} · Exam ${formatDisplayDate(plan.examDate)} · ${plan.daysUntilExam} days · ${plan.dailyHours} hrs/day`,
    MARGIN,
    y,
    9,
    fonts,
    { align: "center", width },
  );
  y -= 20;

  for (const day of plan.days) {
    if (y < 60) {
      page = newPage(pdf);
      y = page.getHeight() - MARGIN;
    }
    const line = `Day ${day.day}  ${formatDisplayDate(day.date)}  ${day.phaseTitle}`;
    page.drawText(line, { x: MARGIN, y, size: 9, font: fonts.latin, color: INK });
    y -= 12;
    for (const part of wrap(`${day.focus} · ${day.hours} hrs`, fonts.latin, 8, width - 10)) {
      page.drawText(part, { x: MARGIN + 10, y, size: 8, font: fonts.latin, color: INK });
      y -= 11;
    }
    y -= 3;
  }

  return Buffer.from(await pdf.save());
}

export async function renderCertificatesPdfFallback(studio: CertificateStudio, recipients: CertificateRecipient[]) {
  const pdf = await PDFDocument.create();
  const fonts = await loadFonts(pdf);
  const landscape = studio.orientation === "landscape";
  const people = recipients.length ? recipients : [{ name: "Student", rollNo: "", className: "", position: "", remarks: "" }];

  for (const recipient of people) {
    const page = newPage(pdf, landscape);
    const width = page.getWidth();
    const height = page.getHeight();
    page.drawRectangle({
      x: 24,
      y: 24,
      width: width - 48,
      height: height - 48,
      borderColor: INK,
      borderWidth: 2,
    });
    page.drawRectangle({
      x: 32,
      y: 32,
      width: width - 64,
      height: height - 64,
      borderColor: INK,
      borderWidth: 0.8,
    });

    let y = height - 80;
    drawText(page, studio.schoolName, 48, y, 16, fonts, { align: "center", width: width - 96 });
    y -= 18;
    drawText(page, studio.subtitle, 48, y, 11, fonts, { align: "center", width: width - 96 });
    y -= 28;
    drawText(page, studio.awardTitle, 48, y, 18, fonts, { align: "center", width: width - 96 });
    y -= 22;
    if (studio.medium !== "en") {
      drawText(page, templateAward(studio.template, "ur"), 48, y, 14, fonts, { align: "center", width: width - 96 });
      y -= 22;
    } else {
      y -= 10;
    }
    const citation = renderCertificateCitation(studio, recipient);
    for (const line of wrap(citation, hasArabicScript(citation) ? fonts.urdu : fonts.latin, 12, width - 140)) {
      drawText(page, line, 70, y, 12, fonts, { align: "center", width: width - 140 });
      y -= 18;
    }
    if (studio.medium === "dual") {
      const urduCitation = renderCertificateCitation({ ...studio, medium: "ur" }, recipient);
      for (const line of wrap(urduCitation, fonts.urdu, 12, width - 140)) {
        drawText(page, line, 70, y, 12, fonts, { align: "center", width: width - 140 });
        y -= 18;
      }
    }
    y -= 10;
    drawText(page, recipient.name, 48, y, 20, fonts, { align: "center", width: width - 96 });
    y -= 22;
    drawText(
      page,
      [recipient.className, recipient.rollNo ? `Roll No. ${recipient.rollNo}` : "", recipient.position]
        .filter(Boolean)
        .join("  ·  "),
      48,
      y,
      11,
      fonts,
      { align: "center", width: width - 96 },
    );
    y = 90;
    drawText(page, formatDisplayDate(studio.date), 48, y, 10, fonts, { align: "center", width: width - 96 });
    page.drawText(studio.teacherLabel, { x: 70, y: 58, size: 10, font: fonts.latin, color: INK });
    page.drawText(studio.principalLabel, {
      x: width - 70 - fonts.latin.widthOfTextAtSize(studio.principalLabel, 10),
      y: 58,
      size: 10,
      font: fonts.latin,
      color: INK,
    });
  }

  return Buffer.from(await pdf.save());
}
