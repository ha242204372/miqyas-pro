export type QuestionSourceLabel = "Your academy" | "Exercise" | "Past paper" | "Additional";

export function questionSourceLabel(input: {
  ownerScope?: string | null;
  isCustom?: boolean | null;
  boardTag?: string | null;
  syllabusTags?: string[] | null;
}): QuestionSourceLabel {
  if (input.ownerScope === "private" || input.isCustom) return "Your academy";
  const haystack = [input.boardTag ?? "", ...(input.syllabusTags ?? [])].join(" ").toLowerCase();
  if (haystack.includes("past") && haystack.includes("paper")) return "Past paper";
  if (haystack.includes("exercise") || haystack.includes("textbook") || input.boardTag === "PTB") return "Exercise";
  return "Additional";
}
