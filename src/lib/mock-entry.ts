import { isValidEmail } from "@/lib/email";

export type MockEntryInput = {
  studentName?: string | null;
  studentEmail?: string | null;
  studentRoll?: string | null;
  accessCode?: string | null;
  expectedCode: string;
};

export type MockEntryResult =
  | { ok: true; studentName: string; studentEmail: string | null; studentRoll: string | null }
  | { ok: false; error: string };

export function normalizeAccessCode(value: string | null | undefined) {
  return (value ?? "").trim().toUpperCase();
}

export function prefillAccessCode(search: string | URLSearchParams | null | undefined) {
  const params = typeof search === "string" ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search) : search;
  return normalizeAccessCode(params?.get("code"));
}

export function validateMockEntry(input: MockEntryInput): MockEntryResult {
  const studentName = (input.studentName ?? "").trim();
  if (!studentName) return { ok: false, error: "Full name is required" };
  const accessCode = normalizeAccessCode(input.accessCode);
  if (!accessCode) return { ok: false, error: "Access code is required" };
  if (accessCode !== normalizeAccessCode(input.expectedCode)) return { ok: false, error: "Invalid access code" };

  const emailRaw = (input.studentEmail ?? "").trim();
  if (emailRaw && !isValidEmail(emailRaw)) return { ok: false, error: "Enter a valid email address" };
  const studentRoll = (input.studentRoll ?? "").trim() || null;
  return {
    ok: true,
    studentName,
    studentEmail: emailRaw ? emailRaw.toLowerCase() : null,
    studentRoll,
  };
}

export function scoreMcqAttempt(
  items: { questionId: string; marks: number; correctOptionIndex: number | null }[],
  answers: Record<string, number | null | undefined>,
) {
  let score = 0;
  let totalMarks = 0;
  const review = items.map((item) => {
    totalMarks += item.marks;
    const selected = answers[item.questionId] ?? null;
    const isCorrect = selected !== null && item.correctOptionIndex !== null && selected === item.correctOptionIndex;
    if (isCorrect) score += item.marks;
    return { questionId: item.questionId, selectedOptionIndex: selected, isCorrect, marks: item.marks };
  });
  const percentage = totalMarks === 0 ? 0 : Number(((score / totalMarks) * 100).toFixed(2));
  return { score, totalMarks, percentage, review };
}

export function mockSharePath(mockId: string, accessCode: string) {
  return `/mock/${mockId}?code=${encodeURIComponent(normalizeAccessCode(accessCode))}`;
}
