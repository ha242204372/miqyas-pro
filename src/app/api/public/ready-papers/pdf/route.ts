import { loadReadyPaper } from "@/lib/ready-papers";
import { error, readJson } from "@/lib/http";
import { getBranding } from "@/lib/branding";
import { validateLogoDataUrl } from "@/lib/logo-data";
import { stampMiqyasPaperPdf } from "@/lib/miqyas-pdf-payload";
import { findPdfBrowser, renderUrlToPdf } from "@/lib/paper-pdf";
import { renderPaperPdfFallback } from "@/lib/paper-pdf-fallback";
import { dropPaperPreview, storePaperPreview } from "@/lib/paper-preview-store";
import { buildPaperSet, type PaperSetLabel } from "@/lib/paper-sets";
import type { Medium, PaperDTO } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const MEDIA = new Set(["en", "ur", "ar", "dual_en_ur", "dual_en_ar"]);

async function renderReadyPdf(request: Request, input: {
  board: string;
  classSlug: string;
  subject: string;
  paperSlug: string;
  mode: "paper" | "key";
  medium: Medium;
  setLabel: PaperSetLabel;
  omr: boolean;
  institute: string;
  address: string;
  logoData?: string;
}) {
  const loaded = await loadReadyPaper(input.board, input.classSlug, input.subject, input.paperSlug, input.medium);
  if (!loaded) return error("Ready paper not found", 404);
  const branding = await getBranding();
  const logo = validateLogoDataUrl(input.logoData || branding.logoData || "/logo.svg");
  if (!logo.ok) return error(logo.error);
  const setQuestions = buildPaperSet(loaded.paper.questions ?? [], input.setLabel, loaded.paper.id);
  const paper: PaperDTO = {
    ...loaded.paper,
    medium: input.medium,
    setCount: 4,
    showOmrSheet: input.mode === "paper" && input.omr && setQuestions.some((question) => question.questionType === "mcq"),
    questions: loaded.paper.questions,
    headerJson: {
      ...(loaded.paper.headerJson ?? {}),
      institute: input.institute || "Miqyas Demo Academy",
      address: input.address || "Lahore, Pakistan",
      ...(logo.dataUrl ? { logoData: logo.dataUrl } : {}),
    },
  };

  const url = new URL(request.url);
  const token = storePaperPreview(paper);
  const printUrl = new URL(`/papers/preview/${token}/print`, url.origin);
  printUrl.searchParams.set("mode", input.mode);
  printUrl.searchParams.set("set", input.setLabel);
  printUrl.searchParams.set("omr", paper.showOmrSheet ? "1" : "0");

  let bytes: Buffer | null = null;
  try {
    const browser = await findPdfBrowser();
    if (browser) {
      try {
        bytes = await renderUrlToPdf(printUrl.toString(), browser);
      } catch {
        bytes = null;
      }
    }
    if (!bytes) {
      bytes = await renderPaperPdfFallback({
        paper: { ...paper, questions: setQuestions.map((question, index) => ({ ...question, sortOrder: index, marksOverride: question.marks })) },
        mode: input.mode,
        setLabel: input.setLabel,
        instituteName: input.institute || "Miqyas Demo Academy",
        instituteAddress: input.address || "Lahore, Pakistan",
        logoData: logo.dataUrl,
      });
    }
  } finally {
    dropPaperPreview(token);
  }
  if (!bytes || bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  try {
    bytes = await stampMiqyasPaperPdf(bytes, paper, input.mode, input.setLabel);
  } catch {
    return error("PDF export did not produce a valid PDF", 500);
  }
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return error("PDF export did not produce a valid PDF", 500);
  const filename = `${input.paperSlug}-set-${input.setLabel}${input.mode === "key" ? "-answer-key" : ""}.pdf`;
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const mediumParam = url.searchParams.get("medium") ?? "dual_en_ur";
  const setParam = url.searchParams.get("set");
  return renderReadyPdf(request, {
    board: url.searchParams.get("board") ?? "",
    classSlug: url.searchParams.get("class") ?? "",
    subject: url.searchParams.get("subject") ?? "",
    paperSlug: url.searchParams.get("paper") ?? "",
    mode: url.searchParams.get("mode") === "key" ? "key" : "paper",
    medium: (MEDIA.has(mediumParam) ? mediumParam : "dual_en_ur") as Medium,
    setLabel: setParam === "B" || setParam === "C" || setParam === "D" ? setParam : "A",
    omr: url.searchParams.get("omr") !== "0",
    institute: url.searchParams.get("institute") || "Miqyas Demo Academy",
    address: url.searchParams.get("address") || "Lahore, Pakistan",
  });
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  const mediumParam = String(body.medium ?? "dual_en_ur");
  const setParam = String(body.set ?? "A");
  return renderReadyPdf(request, {
    board: String(body.board ?? ""),
    classSlug: String(body.classSlug ?? ""),
    subject: String(body.subjectSlug ?? ""),
    paperSlug: String(body.paperSlug ?? ""),
    mode: body.mode === "key" ? "key" : "paper",
    medium: (MEDIA.has(mediumParam) ? mediumParam : "dual_en_ur") as Medium,
    setLabel: setParam === "B" || setParam === "C" || setParam === "D" ? setParam : "A",
    omr: body.omr !== false,
    institute: String(body.institute ?? "Miqyas Demo Academy"),
    address: String(body.address ?? "Lahore, Pakistan"),
    logoData: typeof body.logoData === "string" ? body.logoData : undefined,
  });
}
