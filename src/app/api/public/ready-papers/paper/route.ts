import { loadReadyPaper } from "@/lib/ready-papers";
import { error, json } from "@/lib/http";
import type { Medium } from "@/lib/types";

const MEDIA = new Set(["en", "ur", "ar", "dual_en_ur", "dual_en_ar"]);

export async function GET(request: Request) {
  const url = new URL(request.url);
  const board = url.searchParams.get("board") ?? "";
  const classSlug = url.searchParams.get("class") ?? "";
  const subject = url.searchParams.get("subject") ?? "";
  const paperSlug = url.searchParams.get("paper") ?? "";
  const mediumParam = url.searchParams.get("medium") ?? "dual_en_ur";
  const medium = (MEDIA.has(mediumParam) ? mediumParam : "dual_en_ur") as Medium;
  const loaded = await loadReadyPaper(board, classSlug, subject, paperSlug, medium);
  if (!loaded) return error("Ready paper not found", 404);
  return json({
    paper: loaded.paper,
    summary: loaded.summary,
    subject: loaded.subject,
    related: loaded.papers.filter((paper) => paper.slug !== paperSlug),
  });
}
