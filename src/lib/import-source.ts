export type ImportSource = "pdf" | "office" | "scan";

const OFFICE_EXT = /\.(docx?|xlsx?|csv|txt)$/i;
const SCAN_EXT = /\.(png|jpe?g|webp|gif|bmp|heic)$/i;
const PDF_EXT = /\.pdf$/i;

/** Classify an import from the original file name and MIME type. */
export function importSourceOf(fileName: string, mimeType?: string | null): ImportSource {
  const name = fileName.trim().toLowerCase();
  const mime = (mimeType ?? "").trim().toLowerCase();
  if (mime.startsWith("image/") || SCAN_EXT.test(name) || name.includes("scan")) return "scan";
  if (
    OFFICE_EXT.test(name) ||
    mime.includes("word") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    mime === "text/csv" ||
    mime === "application/csv" ||
    mime === "text/plain"
  ) {
    return "office";
  }
  if (mime === "application/pdf" || PDF_EXT.test(name)) return "pdf";
  return "pdf";
}
