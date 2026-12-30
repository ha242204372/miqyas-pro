import { formatDisplayDate } from "@/lib/academic-dates";
import type { AcademicExportBody } from "@/lib/academic-export";
import { renderCertificateCitation, templateAward } from "@/lib/certificates";
import {
  DATE_SHEET_INSTRUCTIONS_EN,
  DATE_SHEET_INSTRUCTIONS_UR,
  prepareDateSheetRows,
} from "@/lib/date-sheet";

export function AcademicPrintDocument({ doc }: { doc: AcademicExportBody }) {
  if (doc.kind === "syllabus") {
    return (
      <section className="a4-sheet mx-auto bg-white p-8 text-black">
        <h1 className="text-center text-xl font-black">{doc.school}</h1>
        <p className="text-center text-lg font-bold">SYLLABUS PLAN</p>
        <p className="text-center text-sm">
          {doc.classLabel} · {doc.subject} · {doc.plan.totalWeeks} weeks · {doc.plan.weeklyLectures} lectures/week
        </p>
        <p className="mb-4 text-center text-sm">Start {formatDisplayDate(doc.plan.startDate)}</p>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              {["Week", "Start", "Focus", "Chapters", "Status"].map((header) => (
                <th key={header} className="border border-black p-1.5 text-left">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.plan.weeks.map((week) => (
              <tr key={week.week}>
                <td className="border border-black p-1.5">{week.week}</td>
                <td className="border border-black p-1.5">{formatDisplayDate(week.startDate)}</td>
                <td className="border border-black p-1.5">{week.title}</td>
                <td className="border border-black p-1.5">{week.chapters.map((chapter) => chapter.nameEn).join(", ") || "—"}</td>
                <td className="border border-black p-1.5">{week.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  if (doc.kind === "datesheet") {
    const rows = prepareDateSheetRows(doc.sheet.rows);
    const showEn = doc.sheet.medium !== "ur";
    const showUr = doc.sheet.medium !== "en";
    return (
      <section className="a4-sheet mx-auto bg-white p-8 text-black">
        <h1 className="text-center text-xl font-black">{doc.sheet.schoolName}</h1>
        <p className="text-center text-lg font-bold">{doc.sheet.examTitle}</p>
        {showUr ? (
          <p className="font-urdu text-center" dir="rtl">
            تاریخ نامہ امتحان
          </p>
        ) : null}
        <p className="text-center text-sm">
          {doc.sheet.board} · {doc.sheet.classLabel} · {doc.sheet.city} · {doc.sheet.shift} Shift
        </p>
        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr>
              {(showUr && !showEn
                ? ["مضمون", "تاریخ", "دن", "وقت", "نمبر", "کمرہ"]
                : ["Subject", "Date", "Day", "Time", "Marks", "Room"]
              ).map((header) => (
                <th key={header} className="border-2 border-black p-1.5">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="border-2 border-black p-1.5">{row.subject}</td>
                <td className="border-2 border-black p-1.5">{row.displayDate}</td>
                <td className="border-2 border-black p-1.5">
                  {showEn ? row.dayEn : ""}
                  {showEn && showUr ? " / " : ""}
                  {showUr ? <span className="font-urdu">{row.dayUr}</span> : null}
                </td>
                <td className="border-2 border-black p-1.5">
                  {row.startTime}–{row.endTime}
                </td>
                <td className="border-2 border-black p-1.5">{row.marks}</td>
                <td className="border-2 border-black p-1.5">{row.room}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-4 text-xs">
          <p className="font-bold">Instructions / ہدایات</p>
          {showEn
            ? DATE_SHEET_INSTRUCTIONS_EN.map((line) => (
                <p key={line} className="mt-1">
                  • {line}
                </p>
              ))
            : null}
          {showUr
            ? DATE_SHEET_INSTRUCTIONS_UR.map((line) => (
                <p key={line} className="font-urdu mt-1" dir="rtl">
                  • {line}
                </p>
              ))
            : null}
        </div>
      </section>
    );
  }

  if (doc.kind === "revision") {
    return (
      <section className="a4-sheet mx-auto bg-white p-8 text-black">
        <h1 className="text-center text-xl font-black">{doc.school}</h1>
        <p className="text-center text-lg font-bold">REVISION SCHEDULE</p>
        <p className="mb-4 text-center text-sm">
          {doc.classLabel} · {doc.subject} · Exam {formatDisplayDate(doc.plan.examDate)} · {doc.plan.daysUntilExam} days ·{" "}
          {doc.plan.dailyHours} hrs/day
        </p>
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr>
              {["Day", "Date", "Phase", "Focus", "Hours"].map((header) => (
                <th key={header} className="border border-black p-1.5 text-left">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.plan.days.map((day) => (
              <tr key={day.id}>
                <td className="border border-black p-1.5">{day.day}</td>
                <td className="border border-black p-1.5">{formatDisplayDate(day.date)}</td>
                <td className="border border-black p-1.5">{day.phaseTitle}</td>
                <td className="border border-black p-1.5">{day.focus}</td>
                <td className="border border-black p-1.5">{day.hours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    );
  }

  const landscape = doc.studio.orientation === "landscape";
  return (
    <div>
      {doc.recipients.map((recipient, index) => (
        <section
          key={`${recipient.rollNo}-${recipient.name}-${index}`}
          className={`${landscape ? "a4-sheet-landscape" : "a4-sheet"} certificate-print-page mx-auto bg-white p-6 text-black`}
        >
          <div className="certificate-frame flex h-full min-h-[168mm] flex-col justify-between border-4 border-black p-6">
            <div className="text-center">
              <p className="text-2xl font-black">{doc.studio.schoolName}</p>
              <p className="mt-1 text-sm">{doc.studio.subtitle}</p>
              <p className="mt-6 text-xl font-bold">{doc.studio.awardTitle}</p>
              {doc.studio.medium !== "en" ? (
                <p className="font-urdu mt-2 text-lg" dir="rtl">
                  {templateAward(doc.studio.template, "ur")}
                </p>
              ) : null}
            </div>
            <div className="text-center" dir={doc.studio.medium === "ur" ? "rtl" : "ltr"}>
              <p className="text-3xl font-black">{recipient.name}</p>
              <p className="mt-3 text-sm">
                {[recipient.className, recipient.rollNo ? `Roll No. ${recipient.rollNo}` : "", recipient.position]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className={`mx-auto mt-4 max-w-xl text-sm ${doc.studio.medium === "ur" ? "font-urdu" : ""}`} dir={doc.studio.medium === "ur" ? "rtl" : "ltr"}>
                {renderCertificateCitation(doc.studio, recipient)}
              </p>
              {doc.studio.medium === "dual" ? (
                <p className="font-urdu mx-auto mt-2 max-w-xl text-sm" dir="rtl">
                  {renderCertificateCitation({ ...doc.studio, medium: "ur" }, recipient)}
                </p>
              ) : null}
              {recipient.remarks ? <p className="mt-2 text-xs">{recipient.remarks}</p> : null}
            </div>
            <div className="flex items-end justify-between text-sm">
              <div>
                <p className="border-t border-black pt-1">{doc.studio.teacherLabel}</p>
              </div>
              <p>{formatDisplayDate(doc.studio.date)}</p>
              <div>
                <p className="border-t border-black pt-1">{doc.studio.principalLabel}</p>
              </div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
