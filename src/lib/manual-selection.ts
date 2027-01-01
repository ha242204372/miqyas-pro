import { MCQ_MAX, MCQ_MIN } from "@/lib/builder-limits";

export type ManualPickItem = {
  questionId: string;
  marks: number;
};

export function manualMcqCount(items: { questionType?: string }[]) {
  return items.filter((item) => !item.questionType || item.questionType === "mcq").length;
}

export function manualSelectionNotice(count: number) {
  if (count < MCQ_MIN) {
    const needed = MCQ_MIN - count;
    return {
      tone: "warn" as const,
      title: count === 0 ? "No questions picked yet" : `${needed} more MCQ${needed === 1 ? "" : "s"} needed`,
      body: count === 0
        ? "Tick questions in the list to add them here. Pick at least 20 MCQs."
        : `A paper needs 20 to 100 MCQs. Pick ${needed} more to continue.`,
    };
  }
  if (count > MCQ_MAX) {
    return {
      tone: "warn" as const,
      title: "Limit reached: 100 MCQs",
      body: "Remove a question before adding another.",
    };
  }
  return {
    tone: "info" as const,
    title: `Ready: ${count} MCQs`,
    body: "Within the 20 to 100 rule.",
  };
}

export function canContinueManual(count: number) {
  return count >= MCQ_MIN && count <= MCQ_MAX;
}

export function manualContinueMessage(count: number) {
  return `Selected ${count} questions by hand.`;
}

export function sumMarks(items: { marks: number }[]) {
  return items.reduce((sum, item) => sum + (Number.isFinite(item.marks) ? item.marks : 0), 0);
}

export function filterManualQuestions<T extends { stemEn: string; chapterId: string; sourceLabel?: string }>(
  questions: T[],
  filters: { search: string; chapterId: string; source: string; allowedChapterIds: string[] },
) {
  const search = filters.search.trim().toLowerCase();
  return questions.filter((question) => {
    if (filters.allowedChapterIds.length && !filters.allowedChapterIds.includes(question.chapterId)) return false;
    if (filters.chapterId && filters.chapterId !== "all" && question.chapterId !== filters.chapterId) return false;
    if (filters.source && filters.source !== "all" && question.sourceLabel !== filters.source) return false;
    if (search && !question.stemEn.toLowerCase().includes(search)) return false;
    return true;
  });
}
