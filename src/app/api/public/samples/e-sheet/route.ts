import { renderSampleESheetPdf } from "@/lib/esheet-pdf";

export const runtime = "nodejs";

export async function GET() {
  const bytes = await renderSampleESheetPdf();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'attachment; filename="miqyas-esheet-2027-sample.pdf"',
      "Cache-Control": "no-store",
    },
  });
}
