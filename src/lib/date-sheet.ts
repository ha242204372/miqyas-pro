import { formatDisplayDate, isIsoDate, weekdayFromIso } from "@/lib/academic-dates";

export type DateSheetMedium = "en" | "ur" | "dual";
export type DateSheetShift = "Morning" | "Evening";

export type DateSheetRow = {
  id: string;
  subject: string;
  date: string;
  startTime: string;
  endTime: string;
  marks: number;
  room: string;
  instructions: string;
};

export type DateSheetInput = {
  board: string;
  classLabel: string;
  examTitle: string;
  schoolName: string;
  city: string;
  shift: DateSheetShift;
  medium: DateSheetMedium;
  rows: DateSheetRow[];
};

export type DateSheetPreparedRow = DateSheetRow & {
  dayEn: string;
  dayUr: string;
  displayDate: string;
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isClockTime(value: string) {
  return TIME.test(value.trim());
}

export function sortDateSheetRows(rows: DateSheetRow[]): DateSheetRow[] {
  return [...rows].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp) return dateCmp;
    const timeCmp = a.startTime.localeCompare(b.startTime);
    if (timeCmp) return timeCmp;
    return a.subject.localeCompare(b.subject);
  });
}

export function prepareDateSheetRows(rows: DateSheetRow[]): DateSheetPreparedRow[] {
  return sortDateSheetRows(rows).map((row) => {
    const weekday = weekdayFromIso(row.date);
    return {
      ...row,
      dayEn: weekday.en,
      dayUr: weekday.ur,
      displayDate: formatDisplayDate(row.date),
    };
  });
}

export function validateDateSheet(input: DateSheetInput) {
  const errors: string[] = [];
  if (!input.examTitle.trim()) errors.push("Exam title is required.");
  if (!input.schoolName.trim()) errors.push("School name is required.");
  if (!input.classLabel.trim()) errors.push("Class is required.");
  if (!input.rows.length) errors.push("Add at least one subject row.");

  input.rows.forEach((row, index) => {
    const label = `Row ${index + 1}`;
    if (!row.subject.trim()) errors.push(`${label}: subject is required.`);
    if (!isIsoDate(row.date)) errors.push(`${label}: date must be YYYY-MM-DD.`);
    if (!isClockTime(row.startTime) || !isClockTime(row.endTime)) {
      errors.push(`${label}: start and end times must be HH:MM.`);
    } else if (row.startTime >= row.endTime) {
      errors.push(`${label}: end time must be after start time.`);
    }
    if (!Number.isFinite(row.marks) || row.marks <= 0) errors.push(`${label}: marks must be greater than 0.`);
  });

  return { ok: errors.length === 0, errors };
}

export function defaultDateSheetRows(subjects: string[] = ["Biology", "Chemistry", "Physics", "Mathematics", "English", "Urdu"]): DateSheetRow[] {
  const dates = ["2027-03-10", "2027-03-12", "2027-03-15", "2027-03-17", "2027-03-19", "2027-03-22"];
  return subjects.slice(0, 6).map((subject, index) => ({
    id: `row-${index + 1}`,
    subject,
    date: dates[index] ?? "2027-03-24",
    startTime: "09:00",
    endTime: "12:00",
    marks: 75,
    room: `Hall ${String.fromCharCode(65 + index)}`,
    instructions: "Bring admit card and black/blue pen.",
  }));
}

export const DATE_SHEET_INSTRUCTIONS_EN = [
  "Candidates must report 30 minutes before the start time.",
  "Mobile phones and smart watches are not allowed in the examination hall.",
  "Use only black or blue ink. Write the roll number on every answer sheet.",
];

export const DATE_SHEET_INSTRUCTIONS_UR = [
  "امیدوار امتحان شروع ہونے سے ۳۰ منٹ پہلے پہنچیں۔",
  "امتحانی ہال میں موبائل فون اور اسمارٹ واچ ممنوع ہیں۔",
  "صرف سیاہ یا نیلی روشنائی استعمال کریں۔ ہر جوابی کاپی پر رول نمبر لکھیں۔",
];
