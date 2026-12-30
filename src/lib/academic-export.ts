import { dropAcademicPreview, storeAcademicPreview, type AcademicPreviewKind } from "@/lib/academic-preview-store";
import {
  renderCertificatesPdfFallback,
  renderDateSheetPdfFallback,
  renderRevisionPdfFallback,
  renderSyllabusPdfFallback,
} from "@/lib/academic-pdf-fallback";
import type { CertificateRecipient } from "@/lib/certificate-csv";
import type { CertificateStudio } from "@/lib/certificates";
import type { DateSheetInput } from "@/lib/date-sheet";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import type { RevisionPlan } from "@/lib/revision-planner";
import type { SyllabusPlan } from "@/lib/syllabus-planner";

export type AcademicExportBody =
  | {
      kind: "syllabus";
      plan: SyllabusPlan;
      school: string;
      classLabel: string;
      subject: string;
    }
  | {
      kind: "datesheet";
      sheet: DateSheetInput;
    }
  | {
      kind: "revision";
      plan: RevisionPlan;
      school: string;
      classLabel: string;
      subject: string;
    }
  | {
      kind: "certificates";
      studio: CertificateStudio;
      recipients: CertificateRecipient[];
    };

function filenameFor(body: AcademicExportBody) {
  if (body.kind === "syllabus") return "syllabus-plan.pdf";
  if (body.kind === "datesheet") return "exam-date-sheet.pdf";
  if (body.kind === "revision") return "revision-schedule.pdf";
  return "certificates.pdf";
}

async function fallbackPdf(body: AcademicExportBody) {
  if (body.kind === "syllabus") {
    return renderSyllabusPdfFallback(body.plan, {
      school: body.school,
      subject: body.subject,
      classLabel: body.classLabel,
    });
  }
  if (body.kind === "datesheet") return renderDateSheetPdfFallback(body.sheet);
  if (body.kind === "revision") {
    return renderRevisionPdfFallback(body.plan, {
      school: body.school,
      subject: body.subject,
      classLabel: body.classLabel,
    });
  }
  return renderCertificatesPdfFallback(body.studio, body.recipients);
}

export async function renderAcademicPdf(body: AcademicExportBody, origin: string) {
  const token = await storeAcademicPreview(body.kind as AcademicPreviewKind, body);
  const printUrl = new URL(`/academic/print/${token}`, origin);
  let bytes: Buffer | null = null;
  try {
    const browser = await findPdfBrowser();
    if (browser) {
      try {
        const preview = await fetch(printUrl, { cache: "no-store" });
        if (!preview.ok) throw new Error("Academic preview is unavailable");
        bytes = await renderUrlToPdf(printUrl.toString(), browser);
      } catch {
        bytes = null;
      }
    }
    if (!bytes) bytes = await fallbackPdf(body);
  } finally {
    await dropAcademicPreview(token);
  }
  return { bytes, filename: filenameFor(body) };
}

export function pdfResponse(bytes: Buffer, filename: string) {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
