import { error, json, withImporter } from "@/lib/http";
import { detectPdf } from "@/lib/ingest/detect";
import { publicIngestError } from "@/lib/ingest/errors";
import { isScannedPdfError, SCANNED_PDF_CODE, SCANNED_PDF_MESSAGE } from "@/lib/ingest/scanned";
import { validatePdfUpload } from "@/lib/pdf-mcq";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return error("Choose a PDF file to detect.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const uploadError = validatePdfUpload({ name: file.name, type: file.type, size: file.size }, bytes);
  if (uploadError) return error(uploadError);
  try {
    const detect = detectPdf(Buffer.from(bytes), file.name);
    return json({ ...detect, saved: false });
  } catch (err) {
    if (isScannedPdfError(err)) {
      return json({ error: SCANNED_PDF_MESSAGE, code: SCANNED_PDF_CODE }, 422);
    }
    return error(publicIngestError(err, "The PDF could not be read."));
  }
}
