import { error, withImporter } from "@/lib/http";
import { ensureCrop } from "@/lib/ingest/crop";
import { readCachedParse } from "@/lib/ingest/cache";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await withImporter();
  if (auth.response) return auth.response;
  const url = new URL(request.url);
  const hash = url.searchParams.get("hash") ?? "";
  const profile = url.searchParams.get("profile") ?? "";
  const number = Number(url.searchParams.get("number") ?? "0");
  if (!hash || !profile || !Number.isInteger(number) || number < 1) {
    return error("Pass hash, profile, and question number.");
  }
  const cached = readCachedParse(hash, profile);
  const question = cached?.questions.find((row) => row.number === number);
  if (!question) return error("No cached question crop for that hash.", 404);
  const png = ensureCrop(hash, profile, question);
  if (!png) return error("The question crop could not be rendered.", 404);
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
