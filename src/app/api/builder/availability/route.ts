import { getSessionUser } from "@/lib/auth";
import { error, json } from "@/lib/http";
import { loadQuestionViewer } from "@/lib/question-visibility";
import { countChapterAvailability } from "@/lib/questions";
import { sumSelectedChapterCounts } from "@/lib/builder-availability";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const curriculumId = url.searchParams.get("curriculumId")?.trim() ?? "";
  const subjectId = url.searchParams.get("subjectId")?.trim() ?? "";
  const medium = url.searchParams.get("medium");
  if (!curriculumId || !subjectId) return error("curriculumId and subjectId are required");

  const viewer = await loadQuestionViewer(await getSessionUser());
  const chapters = await countChapterAvailability({ curriculumId, subjectId, medium, viewer });
  return json({
    chapters,
    totals: sumSelectedChapterCounts(chapters, Object.keys(chapters)),
  });
}
