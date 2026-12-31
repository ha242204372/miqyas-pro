import { loadReadyPaper } from "@/lib/ready-papers";
import { error, readJson } from "@/lib/http";
import { parseMedium, parseSetLabel } from "@/lib/assemble-builder-paper";
import { paperDocxFilename, renderPaperDocx } from "@/lib/paper-docx";
import { getBranding } from "@/lib/branding";
import { validateLogoDataUrl } from "@/lib/logo-data";
import type { Medium, PaperDTO } from "@/lib/types";

export const runtime = "nodejs";

async function renderReadyDocx(input: {
  board: string;
  classSlug: string;
  subject: string;
  paperSlug: string;
  mode: "paper" | "key";
  medium: Medium;
  setLabel: "A" | "B" | "C" | "D";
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
    headerJson: {
      ...(loaded.paper.headerJson ?? {}),
      institute: input.institute || "Miqyas Demo Academy",
      address: input.address || "Lahore, Pakistan",
      ...(logo.dataUrl ? { logoData: logo.dataUrl } : {}),
    },
  };
  const bytes = await renderPaperDocx({
    paper,
    mode: input.mode,
    setLabel: input.setLabel,
    medium: input.medium,
    instituteName: input.institute || "Miqyas Demo Academy",
    instituteAddress: input.address || "Lahore, Pakistan",
    logoData: logo.dataUrl,
  });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${paperDocxFilename(paper, input.mode, input.setLabel)}"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return renderReadyDocx({
    board: url.searchParams.get("board") ?? "",
    classSlug: url.searchParams.get("class") ?? "",
    subject: url.searchParams.get("subject") ?? "",
    paperSlug: url.searchParams.get("paper") ?? "",
    mode: url.searchParams.get("mode") === "key" ? "key" : "paper",
    medium: parseMedium(url.searchParams.get("medium"), "dual_en_ur"),
    setLabel: parseSetLabel(url.searchParams.get("set")),
    institute: url.searchParams.get("institute") || "Miqyas Demo Academy",
    address: url.searchParams.get("address") || "Lahore, Pakistan",
  });
}

export async function POST(request: Request) {
  const parsed = await readJson(request);
  if (parsed.response) return parsed.response;
  const body = parsed.data;
  return renderReadyDocx({
    board: String(body.board ?? ""),
    classSlug: String(body.classSlug ?? ""),
    subject: String(body.subjectSlug ?? body.subject ?? ""),
    paperSlug: String(body.paperSlug ?? body.paper ?? ""),
    mode: body.mode === "key" ? "key" : "paper",
    medium: parseMedium(String(body.medium ?? "dual_en_ur"), "dual_en_ur"),
    setLabel: parseSetLabel(String(body.set ?? "A")),
    institute: String(body.institute ?? "Miqyas Demo Academy"),
    address: String(body.address ?? "Lahore, Pakistan"),
    logoData: typeof body.logoData === "string" ? body.logoData : undefined,
  });
}
