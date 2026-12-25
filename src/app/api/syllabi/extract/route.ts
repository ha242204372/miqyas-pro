import { error, json, readJson, withUser } from "@/lib/http";
import { parseCsv, parseJson, parseNoticeText } from "@/lib/syllabus-parser";

export async function POST(request: Request) {
  const auth = await withUser();
  if (auth.response) return auth.response;
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    const parsed = await readJson<{ text?: string }>(request);
    if (parsed.response) return parsed.response;
    const text = String(parsed.data.text ?? "");
    if (!text.trim()) return error("Paste syllabus text first");
    return json({ parsed: parseNoticeText(text), extractedText: text, ocr: "paste" });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return error("Choose a file to upload");
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());

  if (name.endsWith(".csv")) {
    const text = buffer.toString("utf8");
    return json({ parsed: parseCsv(text), extractedText: text, ocr: "csv" });
  }
  if (name.endsWith(".json")) {
    const text = buffer.toString("utf8");
    return json({ parsed: parseJson(text), extractedText: text, ocr: "json" });
  }
  if (name.endsWith(".pdf")) {
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      const text = result.text || "";
      await parser.destroy();
      return json({
        parsed: parseNoticeText(text),
        extractedText: text,
        ocr: text.trim() ? "pdf" : "pdf-empty",
        hint: text.trim()
          ? null
          : "No extractable PDF text. Paste the notice text into Quick Paste or the preview grid.",
      });
    } catch {
      return json({
        parsed: { kind: "combined", smartRows: [], pairingRows: [] },
        extractedText: "",
        ocr: "pdf-fallback",
        hint: "PDF text extraction was unavailable. Paste the board notice into the preview grid.",
      });
    }
  }

  if (/\.(png|jpe?g|webp)$/.test(name)) {
    return json({
      parsed: { kind: "combined", smartRows: [], pairingRows: [] },
      extractedText: "",
      ocr: "image-manual",
      hint: "No local OCR engine or OPENAI_API_KEY is required. Paste the screenshot text into Quick Paste, or fill the preview grid manually.",
    });
  }

  return error("Use PNG, JPG, WEBP, PDF, CSV or JSON");
}
