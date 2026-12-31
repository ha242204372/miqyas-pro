export const LOGO_MAX_BYTES = 400_000;

const DATA_URL = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

export type LogoValidation =
  | { ok: true; dataUrl: string | null; mime: "png" | "jpeg" | "webp" | null; bytes: Buffer | null }
  | { ok: false; error: string };

function normalizeMime(value: string): "png" | "jpeg" | "webp" {
  const mime = value.toLowerCase();
  if (mime === "jpg" || mime === "jpeg") return "jpeg";
  if (mime === "webp") return "webp";
  return "png";
}

export function validateLogoDataUrl(value: unknown): LogoValidation {
  if (value === undefined || value === null || value === "") {
    return { ok: true, dataUrl: null, mime: null, bytes: null };
  }
  if (typeof value !== "string") return { ok: false, error: "Logo must be a PNG, JPG, or WebP image." };
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && trimmed.length < 200) {
    return { ok: true, dataUrl: trimmed, mime: null, bytes: null };
  }
  const match = trimmed.match(DATA_URL);
  if (!match) return { ok: false, error: "Logo must be a PNG, JPG, or WebP data URL." };
  const mime = normalizeMime(match[1]);
  let bytes: Buffer;
  try {
    bytes = Buffer.from(match[2].replace(/\s+/g, ""), "base64");
  } catch {
    return { ok: false, error: "Logo image data is not valid base64." };
  }
  if (!bytes.length) return { ok: false, error: "Logo image is empty." };
  if (bytes.length > LOGO_MAX_BYTES) {
    return { ok: false, error: `Logo must be ${Math.round(LOGO_MAX_BYTES / 1000)} KB or smaller.` };
  }
  if (mime === "png" && !(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)) {
    return { ok: false, error: "Logo PNG data is invalid." };
  }
  if (mime === "jpeg" && !(bytes[0] === 0xff && bytes[1] === 0xd8)) {
    return { ok: false, error: "Logo JPEG data is invalid." };
  }
  if (mime === "webp" && !(bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP")) {
    return { ok: false, error: "Logo WebP data is invalid." };
  }
  return { ok: true, dataUrl: `data:image/${mime === "jpeg" ? "jpeg" : mime};base64,${bytes.toString("base64")}`, mime, bytes };
}

export function logoDataOrNull(value: unknown) {
  const parsed = validateLogoDataUrl(value);
  return parsed.ok ? parsed.dataUrl : null;
}
