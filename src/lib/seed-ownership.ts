export function isSeedOwnedQuestion(row: {
  boardTag?: string | null;
  isCustom?: boolean | null;
  syllabusTags?: string[] | null;
}) {
  if (row.isCustom) return false;
  if (row.boardTag === "PDF-MCQ") return false;
  const tags = row.syllabusTags ?? [];
  if (tags.some((tag) => tag.startsWith("adnan-"))) return false;
  if (tags.includes("smart_syllabus_2027")) return true;
  if (tags.some((tag) => /^ptb-\d+-/.test(tag))) return true;
  return row.boardTag === "PTB" && tags.length === 0;
}
