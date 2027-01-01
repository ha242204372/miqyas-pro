import { queryQuestions } from "@/lib/questions";
import type { QuestionViewer } from "@/lib/question-visibility";
import type { QuestionDTO } from "@/lib/types";

export async function loadAssemblePool(input: {
  subjectId: string;
  chapterIds: string[];
  syllabusTag?: string | null;
  viewer?: QuestionViewer;
}): Promise<{ pool: QuestionDTO[]; syllabusFallback: boolean; syllabusTag: string | null }> {
  const syllabusTag = input.syllabusTag?.trim() || null;
  const tagged = await queryQuestions({
    subjectId: input.subjectId,
    chapterIds: input.chapterIds,
    syllabusTag,
    limit: 5000,
    viewer: input.viewer,
  });
  if (tagged.length || !syllabusTag) {
    return { pool: tagged, syllabusFallback: false, syllabusTag };
  }
  const pool = await queryQuestions({
    subjectId: input.subjectId,
    chapterIds: input.chapterIds,
    limit: 5000,
    viewer: input.viewer,
  });
  return { pool, syllabusFallback: true, syllabusTag };
}
