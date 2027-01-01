export const PDF_READER_MISSING_CODE = "pdf_reader_missing";
export const PDF_READER_MISSING_MESSAGE =
  "PDF reading is not set up on this server. Contact an admin.";

export class PdfReaderMissingError extends Error {
  code = PDF_READER_MISSING_CODE;
  constructor() {
    super(PDF_READER_MISSING_MESSAGE);
    this.name = "PdfReaderMissingError";
  }
}

export function isMissingPymupdf(raw: string) {
  return /No module named ['"]pymupdf['"]|ModuleNotFoundError:\s*No module named ['"]?pymupdf/i.test(raw);
}

export function isPdfReaderMissingError(err: unknown): err is PdfReaderMissingError {
  return (
    err instanceof PdfReaderMissingError ||
    (err instanceof Error && (err.message === PDF_READER_MISSING_MESSAGE || (err as { code?: string }).code === PDF_READER_MISSING_CODE))
  );
}
