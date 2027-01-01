import { loadReadyPaper } from "@/lib/ready-papers";
import { error, readJson } from "@/lib/http";
import { parseMedium } from "@/lib/assemble-builder-paper";
import { bundleFilename, isZip, renderPaperBundle } from "@/lib/paper-bundle";
import { getBranding } from "@/lib/branding";
import { validateLogoDataUrl } from "@/lib/logo-data";
import type { Medium, PaperDTO } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

async function renderReadyBundle(request: Request, input: {
  board: string;
  classSlug: string;
  subject: string;
  paperSlug: string;
  medium: Medium;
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
  const paper: PaperDTO = {
    ...loaded.paper,
    medium: input.medium,
    setCount: 4,
    showOmrSheet: input.omr,
    headerJson: {
      ...(loaded.paper.headerJson ?? {}),
      institute: input.institute || "Miqyas Demo Academy",
      address: input.address || "Lahore, Pakistan",
      ...(logo.dataUrl ? { logoData: logo.dataUrl } : {}),
    },
  };
  try {
    const bytes = await renderPaperBundle({
      paper,
      origin: new URL(request.url).origin,
      instituteName: input.institute || "Miqyas Demo Academy",
      instituteAddress: input.address || "Lahore, Pakistan",
      logoData: logo.dataUrl,
      includeOmr: input.omr,
    });
    if (!isZip(bytes)) return error("Bundle export did not produce a valid ZIP", 500);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${bundleFilename(paper)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return error(err instanceof Error ? err.message : "Bundle export failed", 500);
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return renderReadyBundle(request, {
    board: url.searchParams.get("board") ?? "",
    classSlug: url.searchParams.get("class") ?? "",
    subject: url.searchParams.get("subject") ?? "",
    paperSlug: url.searchParams.get("paper") ?? "",
    medium: parseMedium(url.searchParams.get("medium"), "dual_en_ur"),
    omr: url.searchParams.get("omr") !== "0",
    institute: url.searchParams.get("institute") || "Miqyas Demo Academy",
    address: url.searchParams.get("address") || "Lahore, Pakistan",
  });
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  return renderReadyBundle(request, {
    board: String(body.board ?? ""),
    classSlug: String(body.classSlug ?? ""),
    subject: String(body.subjectSlug ?? body.subject ?? ""),
    paperSlug: String(body.paperSlug ?? body.paper ?? ""),
    medium: parseMedium(String(body.medium ?? "dual_en_ur"), "dual_en_ur"),
    omr: body.omr !== false,
    institute: String(body.institute ?? "Miqyas Demo Academy"),
    address: String(body.address ?? "Lahore, Pakistan"),
    logoData: typeof body.logoData === "string" ? body.logoData : undefined,
  });
}
