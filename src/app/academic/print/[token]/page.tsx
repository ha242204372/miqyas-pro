import { notFound } from "next/navigation";
import { AcademicPrintDocument } from "@/components/AcademicPrintDocument";
import { readAcademicPreview } from "@/lib/academic-preview-store";
import type { AcademicExportBody } from "@/lib/academic-export";

export const dynamic = "force-dynamic";

export default async function AcademicPrintPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const entry = await readAcademicPreview(token);
  if (!entry) notFound();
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
