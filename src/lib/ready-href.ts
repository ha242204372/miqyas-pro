export function classSlugFor(gradeSlug: string) {
  if (!/^\d+$/.test(gradeSlug)) return gradeSlug;
  const n = Number(gradeSlug);
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}-class`;
}

export function readyHref(board: string, classSlug: string, subjectSlug?: string, paperSlug?: string) {
  const base = `/ready-papers/${board}/${classSlug}`;
  if (!subjectSlug) return base;
  if (!paperSlug) return `${base}/${subjectSlug}`;
  return `${base}/${subjectSlug}/${paperSlug}`;
}
