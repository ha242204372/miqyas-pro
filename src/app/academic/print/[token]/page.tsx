import { AcademicPrintDocument } from "@/components/AcademicPrintDocument";
import { readAcademicPreview } from "@/lib/academic-preview-store";
import type { AcademicExportBody } from "@/lib/academic-export";

export default async function AcademicPrintPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const entry = readAcademicPreview(token);
  if (!entry) {
    return (
      <div className="print-root p-8 text-black">
        <p>This academic preview expired. Generate the PDF again.</p>
      </div>
    );
  }
  const landscape =
    entry.kind === "certificates" &&
    typeof entry.payload === "object" &&
    entry.payload !== null &&
    "studio" in entry.payload &&
    (entry.payload as AcademicExportBody & { kind: "certificates" }).studio?.orientation === "landscape";

  return (
    <div className={`print-root ${landscape ? "print-landscape" : ""}`}>
      <AcademicPrintDocument doc={entry.payload as AcademicExportBody} />
    </div>
  );
}
