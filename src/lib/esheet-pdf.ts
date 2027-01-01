import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

export async function renderSampleESheetPdf() {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.08, 0.1, 0.16);

  page.drawText("PUNJAB BOARDS", { x: 210, y: 800, size: 11, font: bold, color: ink });
  page.drawText("E-Sheet 2027 sample", { x: 214, y: 784, size: 14, font: bold, color: ink });
  page.drawText("Miqyas Demo Academy  |  Class 9 Physics  |  Morning", { x: 150, y: 766, size: 9, font, color: ink });
  page.drawText("Candidate name ................................", { x: 40, y: 740, size: 10, font, color: ink });
  page.drawText("Roll number", { x: 40, y: 716, size: 10, font: bold, color: ink });

  for (let col = 0; col < 6; col += 1) {
    const x = 40 + col * 28;
    page.drawRectangle({ x, y: 688, width: 18, height: 18, borderColor: ink, borderWidth: 0.8 });
    for (let digit = 0; digit <= 9; digit += 1) {
      page.drawCircle({ x: x + 9, y: 676 - digit * 14, size: 5, borderColor: ink, borderWidth: 0.7 });
      page.drawText(String(digit), { x: x + 6.5, y: 673 - digit * 14, size: 6, font, color: ink });
    }
  }

  page.drawText("Question 1  MCQ responses", { x: 240, y: 716, size: 10, font: bold, color: ink });
  for (let q = 0; q < 12; q += 1) {
    const y = 692 - q * 22;
    page.drawText(String(q + 1).padStart(2, "0"), { x: 240, y, size: 9, font, color: ink });
    ["A", "B", "C", "D"].forEach((label, index) => {
      const x = 270 + index * 28;
      page.drawCircle({ x, y: y + 3, size: 7, borderColor: ink, borderWidth: 0.8 });
      page.drawText(label, { x: x - 3, y: y, size: 7, font, color: ink });
    });
  }

  page.drawText("Sample sheet for preview. Not a submitted candidate script.", { x: 40, y: 48, size: 9, font, color: ink });
  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
