import { readFile } from "node:fs/promises";
import path from "node:path";
import { validateLogoDataUrl } from "@/lib/logo-data";

export type ExportLogo = { bytes: Buffer; mime: "png" | "jpeg" };

const DEFAULT_LOGO = "/logo.svg";

function publicFile(logoPath: string) {
  const relative = logoPath.replace(/^\/+/, "");
  if (!relative || relative.includes("..")) return null;
  return path.join(process.cwd(), "public", relative);
}

export async function resolveExportLogo(logoData?: string | null): Promise<ExportLogo | null> {
  const source = (logoData ?? "").trim() || DEFAULT_LOGO;
  const parsed = validateLogoDataUrl(source);
  if (parsed.ok && parsed.bytes && (parsed.mime === "png" || parsed.mime === "jpeg")) {
    return { bytes: parsed.bytes, mime: parsed.mime };
  }

  const logoPath = source.startsWith("/") ? source : DEFAULT_LOGO;
  const rasterPath = logoPath.endsWith(".svg") ? logoPath.replace(/\.svg$/i, ".png") : logoPath;
  const file = publicFile(rasterPath.startsWith("/") ? rasterPath : `/${rasterPath}`);
  const bytes = file ? await readFile(file).catch(() => null) : null;
  if (bytes && rasterPath.endsWith(".png")) return { bytes, mime: "png" };
  if (bytes && (rasterPath.endsWith(".jpg") || rasterPath.endsWith(".jpeg"))) return { bytes, mime: "jpeg" };
  if (logoPath !== DEFAULT_LOGO) return resolveExportLogo(DEFAULT_LOGO);
  return null;
}

export function pdfHasEmbeddedImage(bytes: Uint8Array) {
  const text = Buffer.from(bytes).toString("latin1");
  return text.includes("/Subtype /Image") || text.includes("/Subtype/Image");
}
