export const SCANNED_PDF_CODE = "scanned_pdf";
export const SCANNED_PDF_STATUS = "no_text_layer";
export const SCANNED_PDF_MESSAGE =
  "This PDF is a scanned image, so it can't be read automatically. Add the questions by hand or upload a text PDF.";

export function scannedPdfBody() {
  return { status: SCANNED_PDF_STATUS, message: SCANNED_PDF_MESSAGE };
}
export const SCANNED_CHARS_PER_PAGE = 20;

export class ScannedPdfError extends Error {
  code = SCANNED_PDF_CODE;
  constructor() {
    super(SCANNED_PDF_MESSAGE);
  }
}

export function isScannedTextLayer(textChars: number, pageCount: number) {
  const pages = Math.max(pageCount, 1);
  return textChars < SCANNED_CHARS_PER_PAGE * pages;
}

export function isScannedPdfError(err: unknown): err is ScannedPdfError {
  return err instanceof ScannedPdfError || (err instanceof Error && err.message === SCANNED_PDF_MESSAGE);
}
