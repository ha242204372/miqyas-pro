export const REPORT_REASONS = [
  { id: "wrong_answer", label: "Wrong answer" },
  { id: "typo", label: "Typo" },
  { id: "wrong_chapter", label: "Wrong chapter" },
  { id: "other", label: "Other" },
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number]["id"];
export type ReportStatus = "open" | "fixed" | "dismissed";

export function isReportReason(value: string): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value);
}

export function reasonLabel(value: string) {
  return REPORT_REASONS.find((reason) => reason.id === value)?.label ?? value;
}
