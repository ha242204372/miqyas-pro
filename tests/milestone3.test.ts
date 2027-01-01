import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { weekdayFromIso } from "../src/lib/academic-dates";
import {
  interpolateCitation,
  parseCertificateCsv,
  SAMPLE_CERTIFICATE_CSV,
} from "../src/lib/certificate-csv";
import { defaultCertificateStudio, renderCertificateCitation } from "../src/lib/certificates";
import { defaultDateSheetRows, prepareDateSheetRows, sortDateSheetRows, validateDateSheet } from "../src/lib/date-sheet";
import { planRevision } from "../src/lib/revision-planner";
import { milestoneKinds, planSyllabus } from "../src/lib/syllabus-planner";

const CHAPTERS = Array.from({ length: 10 }, (_, index) => ({
  id: `ch-${index + 1}`,
  nameEn: `Chapter ${index + 1}`,
  nameUr: `باب ${index + 1}`,
  sortOrder: index + 1,
}));

describe("Syllabus Planner weekly distribution", () => {
  it("spreads every chapter across teaching weeks and places test milestones", () => {
    const plan = planSyllabus({
      chapters: CHAPTERS,
      startDate: "2026-09-01",
      totalWeeks: 16,
      weeklyLectures: 5,
    });
    assert.equal(plan.weeks.length, 16);
    assert.equal(plan.totalWeeks, 16);
    const assigned = plan.weeks.flatMap((week) => week.chapters.map((chapter) => chapter.id));
    assert.deepEqual(assigned, CHAPTERS.map((chapter) => chapter.id));
    const kinds = new Set(plan.weeks.map((week) => week.kind));
    assert.equal(kinds.has("quarter-test"), true);
    assert.equal(kinds.has("half-book"), true);
    assert.equal(kinds.has("full-book"), true);
    assert.equal(kinds.has("chapter-test"), true);
    assert.equal(plan.weeks[0]?.startDate, "2026-09-01");
    assert.equal(plan.weeks[1]?.startDate, "2026-09-08");
    assert.equal(plan.weeks.every((week) => week.status === "Planned"), true);
    assert.equal(plan.weeks.at(-1)?.kind, "full-book");
  });

  it("clamps teaching weeks to 12–36 and keeps milestone kinds deterministic", () => {
    const short = planSyllabus({ chapters: CHAPTERS, startDate: "2026-09-01", totalWeeks: 4, weeklyLectures: 5 });
    const long = planSyllabus({ chapters: CHAPTERS, startDate: "2026-09-01", totalWeeks: 40, weeklyLectures: 5 });
    assert.equal(short.weeks.length, 12);
    assert.equal(long.weeks.length, 36);
    assert.deepEqual(milestoneKinds(16, 10), milestoneKinds(16, 10));
  });
});

describe("Date Sheet sorting, weekdays, and validation", () => {
  it("sorts rows by date then start time and formats the weekday from the ISO date", () => {
    const rows = defaultDateSheetRows(["Physics", "Biology", "English"]);
    const shuffled = [rows[2], rows[0], rows[1]].map((row, index) => ({
      ...row,
      date: index === 0 ? "2027-03-15" : index === 1 ? "2027-03-10" : "2027-03-12",
    }));
    const sorted = sortDateSheetRows(shuffled);
    assert.deepEqual(
      sorted.map((row) => row.date),
      ["2027-03-10", "2027-03-12", "2027-03-15"],
    );
    const wednesday = weekdayFromIso("2027-03-10");
    assert.equal(wednesday.en, "Wednesday");
    assert.equal(wednesday.ur, "بدھ");
    const prepared = prepareDateSheetRows(sorted);
    assert.equal(prepared[0]?.dayEn, "Wednesday");
    assert.equal(prepared[0]?.displayDate, "10 March 2027");
  });

  it("rejects missing subjects, inverted times, and empty sheets", () => {
    const invalid = validateDateSheet({
      board: "PTB",
      classLabel: "Class 9",
      examTitle: "",
      schoolName: "Academy",
      city: "Lahore",
      shift: "Morning",
      medium: "en",
      rows: [
        {
          id: "1",
          subject: "",
          date: "2027-03-10",
          startTime: "12:00",
          endTime: "09:00",
          marks: 0,
          room: "A",
          instructions: "",
        },
      ],
    });
    assert.equal(invalid.ok, false);
    assert.equal(invalid.errors.some((error) => /title/i.test(error)), true);
    assert.equal(invalid.errors.some((error) => /subject/i.test(error)), true);
    assert.equal(invalid.errors.some((error) => /end time/i.test(error)), true);

    const valid = validateDateSheet({
      board: "PTB",
      classLabel: "Class 9",
      examTitle: "Mid-Term Examination 2026",
      schoolName: "Miqyas Demo Academy",
      city: "Lahore",
      shift: "Morning",
      medium: "dual",
      rows: defaultDateSheetRows(),
    });
    assert.equal(valid.ok, true);
  });
});

describe("Revision Planner 3-phase generator", () => {
  it("builds concept, MCQ, and timed-mock phases with ready-paper and practice links", () => {
    const plan = planRevision({
      chapters: CHAPTERS,
      examDate: "2027-03-15",
      today: "2027-02-22",
      daysUntilExam: 21,
      dailyHours: 3,
      boardSlug: "ptb",
      gradeSlug: "9",
      subjectSlug: "biology",
    });
    assert.equal(plan.daysUntilExam, 21);
    assert.equal(plan.days.length, 21);
    assert.equal(plan.phaseDays.phase1 + plan.phaseDays.phase2 + plan.phaseDays.phase3, 21);
    assert.equal(plan.days[0]?.phase, 1);
    assert.match(plan.days[0]?.phaseTitle ?? "", /Concept/);
    const phase2 = plan.days.find((day) => day.phase === 2);
    const phase3 = plan.days.find((day) => day.phase === 3);
    assert.ok(phase2);
    assert.ok(phase3);
    assert.match(phase2?.phaseTitle ?? "", /MCQs/);
    assert.match(phase3?.phaseTitle ?? "", /Timed Mocks/);
    assert.equal(plan.days[0]?.readyPaperHref.startsWith("/ready-papers/ptb/9th-class/biology/chapter-"), true);
    assert.equal(plan.days[0]?.practiceHref.startsWith("/practice?ready=ptb/9th-class/biology/"), true);
    assert.equal(phase3?.readyPaperHref.includes("/first-half") || phase3?.readyPaperHref.includes("/full-book"), true);
    assert.equal(plan.days.at(-1)?.date, "2027-03-14");
  });
});

describe("Certificate CSV bulk parser", () => {
  it("parses UTF-8 Urdu names, quoted commas, header aliases, and blank lines", () => {
    const parsed = parseCertificateCsv(SAMPLE_CERTIFICATE_CSV);
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.rowCount, 6);
    assert.equal(parsed.skippedBlank, 0);
    assert.equal(parsed.recipients[1]?.name, "محمد علی");
    assert.equal(parsed.recipients[3]?.name, "Hassan, Ahmed");
    assert.equal(parsed.recipients[4]?.name, "زینب فاطمہ");

    const withBlank = parseCertificateCsv(`name,rollNo,className,position,remarks
Ayesha Khan,101,9th Biology,1st,Academic Excellence

Hamza Sheikh,106,1st Year ICS,,Science Fair
`);
    assert.equal(withBlank.rowCount, 2);
    assert.equal(withBlank.skippedBlank, 1);

    const aliased = parseCertificateCsv(`Student Name,Roll No,Class,Rank,Notes
"Ayesha Khan",101,9th Biology,1st,Top
`);
    assert.equal(aliased.rowCount, 1);
    assert.equal(aliased.recipients[0]?.rollNo, "101");
    assert.equal(aliased.recipients[0]?.className, "9th Biology");
    assert.equal(aliased.recipients[0]?.position, "1st");
  });

  it("interpolates citation tokens for each recipient", () => {
    const text = interpolateCitation(
      "This is to certify that {{name}} of {{class}} (Roll No. {{rollNo}}) secured {{position}} position.",
      { name: "Fatima Noor", className: "9th Biology", position: "3rd", rollNo: "103" },
    );
    assert.equal(text.includes("Fatima Noor"), true);
    assert.equal(text.includes("9th Biology"), true);
    assert.equal(text.includes("103"), true);
    assert.equal(text.includes("3rd"), true);
    assert.equal(text.includes("{{name}}"), false);
  });

  it("formats honour phrasing with and without a position", () => {
    const studio = defaultCertificateStudio();
    const ranked = renderCertificateCitation(studio, {
      name: "Ayesha Khan",
      rollNo: "101",
      className: "9th Biology",
      position: "1st",
      remarks: "",
    });
    const unranked = renderCertificateCitation(studio, {
      name: "Hassan, Ahmed",
      rollNo: "104",
      className: "10th Physics",
      position: "",
      remarks: "",
    });
    assert.equal(ranked.includes("awarded this honour with 1st position."), true);
    assert.equal(unranked.includes("awarded this honour."), true);
    assert.equal(unranked.includes("honour ."), false);
    assert.equal(unranked.includes("honour  ."), false);
  });
});
