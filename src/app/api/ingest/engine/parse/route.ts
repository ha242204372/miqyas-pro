import { error, json, withImporter } from "@/lib/http";
import { readCachedParse } from "@/lib/ingest/cache";
import { publicIngestError } from "@/lib/ingest/errors";
import { isScannedPdfError, SCANNED_PDF_CODE, SCANNED_PDF_MESSAGE } from "@/lib/ingest/scanned";
import { loadIngestSourceContext } from "@/lib/ingest-catalog";
import { parseIngestPdf } from "@/lib/ingest/parse";
import { findSubjectDuplicates } from "@/lib/pdf-mcq-duplicates";
import type { BankDuplicateRow } from "@/lib/ingest-source-tag";
import { validatePdfUpload } from "@/lib/pdf-mcq";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const url = new URL(request.url);
  const hash = url.searchParams.get("hash") ?? "";
  const profile = url.searchParams.get("profile") ?? "";
  if (!hash || !profile) return error("Pass hash and profile to read a cached parse.");
  const cached = readCachedParse(hash, profile);
  if (!cached) return error("No cached parse for that file hash.", 404);
  return json({ ...cached, cached: true, saved: false });
}

export async function POST(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 21 * 1024 * 1024) return error("PDF exceeds the 20 MB size limit.");

  const form = await request.formData().catch(() => null);
  if (!form) return error("Upload a PDF to parse.");
  const file = form.get("file");
  if (!(file instanceof File)) return error("Choose a PDF file to parse.");
  if (file.size > 20 * 1024 * 1024) return error("PDF exceeds the 20 MB size limit.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const uploadError = validatePdfUpload({ name: file.name, type: file.type, size: file.size }, bytes);
  if (uploadError) return error(uploadError);

  const profile = String(form.get("profile") ?? "").trim() || null;
  const subjectId = String(form.get("subjectId") ?? "").trim();
  const chapterId = String(form.get("chapterId") ?? "").trim();
  const skipCache = String(form.get("skipCache") ?? "") === "1";
  const stream = (request.headers.get("accept") ?? "").includes("application/x-ndjson");

  let existing: BankDuplicateRow[] = [];
  if (subjectId) {
    try {
      existing = await findSubjectDuplicates(subjectId);
    } catch {
      existing = [];
    }
  }
  const source = chapterId ? await loadIngestSourceContext(chapterId, profile) : null;

  try {
    if (!stream) {
      const result = await parseIngestPdf({
        bytes,
        fileName: file.name,
        profile,
        skipCache,
        existing,
        chapterId,
        source,
      });
      return json(result);
    }

    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        try {
          const result = await parseIngestPdf({
            bytes,
            fileName: file.name,
            profile,
            skipCache,
            existing,
            chapterId,
            source,
            onProgress: (event) => send(event),
          });
          send({ type: "result", result });
        } catch (err) {
          send({
            type: "error",
            error: isScannedPdfError(err) ? SCANNED_PDF_MESSAGE : publicIngestError(err, "The PDF could not be read."),
            code: isScannedPdfError(err) ? SCANNED_PDF_CODE : undefined,
          });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(body, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (isScannedPdfError(err)) {
      return json({ error: SCANNED_PDF_MESSAGE, code: SCANNED_PDF_CODE }, 422);
    }
    return error(publicIngestError(err, "The PDF is corrupt or could not be opened."));
  }
}
