"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bubble, DigitBoxes, OmGrid, OsmPage } from "@/components/OsmPage";
import { ScaledPreview } from "@/components/ScaledPreview";
import { parseEsheetQuery } from "@/lib/esheet-query";

type Branding = {
  nameEn: string;
  logoData: string | null;
};

const CLASS_SUB: Record<string, string> = {
  "9th": "9th Class (Matric Part I)",
  "10th": "10th Class (Matric Part II)",
  "1st Year": "1st Year (Intermediate Part I)",
  "2nd Year": "2nd Year (Intermediate Part II)",
  IGCSE: "IGCSE",
};

type PageKind =
  | { kind: "cover" }
  | { kind: "separator" }
  | { kind: "mcq" }
  | { kind: "short"; label: string }
  | { kind: "long"; q: number; page: number; pages: number };

function ESheetInner() {
  const search = useSearchParams();
  const prefill = parseEsheetQuery(search);
  const [klass, setKlass] = useState(prefill.klass && CLASS_SUB[prefill.klass] ? prefill.klass : "9th");
  const [subject, setSubject] = useState(prefill.subject || "Physics");
  const [examTitle, setExamTitle] = useState(prefill.title || "Send-up Examination 2027");
  const [school, setSchool] = useState("Miqyas Demo Academy");
  const [logo, setLogo] = useState<string | null>(null);
  const [shift, setShift] = useState<"Morning" | "Evening">("Morning");
  const [mcqCount, setMcqCount] = useState(prefill.mcqCount ?? 12);
  const [optionMode, setOptionMode] = useState<"A-D" | "A-E">("A-D");
  const [q2Parts, setQ2Parts] = useState(prefill.q2Parts ?? 6);
  const [q3Parts, setQ3Parts] = useState(prefill.q3Parts ?? 6);
  const [q4Parts, setQ4Parts] = useState(prefill.q4Parts ?? 3);
  const [longCount, setLongCount] = useState(prefill.longCount ?? 3);
  const [longPages, setLongPages] = useState(3);
  const [duplex, setDuplex] = useState(true);
  const [active, setActive] = useState(0);
  const [printAll, setPrintAll] = useState(false);

  useEffect(() => {
    fetch("/api/public/branding")
      .then((r) => r.json())
      .then((d) => {
        const b = d.branding as Branding | undefined;
        if (b?.nameEn) setSchool(b.nameEn);
        if (b?.logoData) setLogo(b.logoData);
      })
      .catch(() => undefined);
  }, []);

  const options = optionMode === "A-E" ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
  const footer = school
    ? `${school} — Practice E-Sheet`
    : "Miqyas Pro Practice E-Sheet — Not an official board document";

  const pages = useMemo(() => {
    const list: PageKind[] = [{ kind: "cover" }];
    if (duplex) list.push({ kind: "separator" });
    list.push({ kind: "mcq" });
    if (duplex) list.push({ kind: "separator" });
    const shorts: string[] = [];
    for (let i = 1; i <= q2Parts; i += 1) shorts.push(`Q. No. 2 (${roman(i)})`);
    for (let i = 1; i <= q3Parts; i += 1) shorts.push(`Q. No. 3 (${roman(i)})`);
    for (let i = 1; i <= q4Parts; i += 1) shorts.push(`Q. No. 4 (${roman(i)})`);
    for (let i = 0; i < shorts.length; i += 2) {
      list.push({ kind: "short", label: `${shorts[i]}||${shorts[i + 1] ?? ""}` });
    }
    for (let q = 0; q < longCount; q += 1) {
      for (let p = 1; p <= longPages; p += 1) {
        list.push({ kind: "long", q: 5 + q, page: p, pages: longPages });
      }
    }
    return list;
  }, [duplex, q2Parts, q3Parts, q4Parts, longCount, longPages]);

  const total = pages.length;
  const visible = printAll ? pages : [pages[Math.min(active, total - 1)]];

  function onLogo(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogo(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">BISE / Punjab Board 2027</p>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Authentic practice E-Sheet answer book</h1>
        <div className="glass-panel mt-4 grid min-w-0 gap-3 overflow-hidden p-4 md:grid-cols-3">
          <select className="rounded-xl px-3 py-2" value={klass} onChange={(e) => setKlass(e.target.value)}>
            {Object.keys(CLASS_SUB).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input className="rounded-xl px-3 py-2" value={subject} onChange={(e) => setSubject(e.target.value)} />
          <input className="rounded-xl px-3 py-2" value={examTitle} onChange={(e) => setExamTitle(e.target.value)} />
          <input className="rounded-xl px-3 py-2" value={school} onChange={(e) => setSchool(e.target.value)} />
          <input type="file" accept="image/*" className="w-full min-w-0 rounded-xl px-3 py-2 text-sm" onChange={(e) => onLogo(e.target.files?.[0] ?? null)} />
          <select className="rounded-xl px-3 py-2" value={shift} onChange={(e) => setShift(e.target.value as "Morning" | "Evening")}>
            <option>Morning</option>
            <option>Evening</option>
          </select>
          <label className="text-sm text-[var(--th-text-2)]">
            MCQ count
            <input type="number" min={12} max={20} className="mt-1 w-full rounded-xl px-3 py-2" value={mcqCount} onChange={(e) => setMcqCount(Math.min(20, Math.max(12, Number(e.target.value))))} />
          </label>
          <select className="rounded-xl px-3 py-2" value={optionMode} onChange={(e) => setOptionMode(e.target.value as "A-D" | "A-E")}>
            <option value="A-D">MCQ A–D</option>
            <option value="A-E">MCQ A–E</option>
          </select>
          <label className="text-sm text-[var(--th-text-2)]">
            Q2 parts
            <input type="number" min={1} max={12} className="mt-1 w-full rounded-xl px-3 py-2" value={q2Parts} onChange={(e) => setQ2Parts(Number(e.target.value))} />
          </label>
          <label className="text-sm text-[var(--th-text-2)]">
            Q3 parts
            <input type="number" min={1} max={12} className="mt-1 w-full rounded-xl px-3 py-2" value={q3Parts} onChange={(e) => setQ3Parts(Number(e.target.value))} />
          </label>
          <label className="text-sm text-[var(--th-text-2)]">
            Q4 parts
            <input type="number" min={1} max={12} className="mt-1 w-full rounded-xl px-3 py-2" value={q4Parts} onChange={(e) => setQ4Parts(Number(e.target.value))} />
          </label>
          <label className="text-sm text-[var(--th-text-2)]">
            Long questions
            <input type="number" min={1} max={5} className="mt-1 w-full rounded-xl px-3 py-2" value={longCount} onChange={(e) => setLongCount(Number(e.target.value))} />
          </label>
          <label className="text-sm text-[var(--th-text-2)]">
            Pages per long question
            <input type="number" min={1} max={4} className="mt-1 w-full rounded-xl px-3 py-2" value={longPages} onChange={(e) => setLongPages(Number(e.target.value))} />
          </label>
          <label className="flex items-center gap-2 text-sm text-[var(--th-text)]">
            <input type="checkbox" checked={duplex} onChange={(e) => setDuplex(e.target.checked)} />
            Duplex separator pages
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => { setPrintAll(false); setActive((n) => Math.max(0, n - 1)); }}>
            Previous page
          </button>
          <span className="text-sm text-[var(--th-text-2)]">
            Page {String(Math.min(active, total - 1) + 1).padStart(2, "0")} of {String(total).padStart(2, "0")}
          </span>
          <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={() => { setPrintAll(false); setActive((n) => Math.min(total - 1, n + 1)); }}>
            Next page
          </button>
          <button
            type="button"
            className="btn-primary px-4 py-2 text-sm"
            onClick={() => {
              setPrintAll(true);
              setTimeout(() => window.print(), 50);
            }}
          >
            Print All A4 Pages
          </button>
        </div>
      </div>

      {visible.map((page, idx) => {
        const pageNo = printAll ? idx + 1 : Math.min(active, total - 1) + 1;
        return (
          <div key={`${page.kind}-${pageNo}-${idx}`} className={printAll && idx > 0 ? "print-break" : ""}>
            <ScaledPreview>
              <OsmPage
                page={pageNo}
                total={total}
                subject={subject}
                klass={CLASS_SUB[klass] ?? klass}
                footer={footer}
                showCenterHeader={pageNo > 1}
              >
                {page.kind === "cover" ? (
                  <CoverPage
                    logo={logo}
                    examTitle={examTitle}
                    subject={subject}
                    klass={CLASS_SUB[klass] ?? klass}
                    shift={shift}
                    school={school}
                  />
                ) : null}
                {page.kind === "separator" ? (
                  <div className="flex h-[230mm] items-center justify-center border-2 border-black">
                    <p className="text-3xl font-black tracking-wide">DO NOT WRITE ON THIS PAGE</p>
                  </div>
                ) : null}
                {page.kind === "mcq" ? <McqMarksPage count={mcqCount} options={options} /> : null}
                {page.kind === "short" ? <ShortPage labels={page.label.split("||").filter(Boolean)} /> : null}
                {page.kind === "long" ? <LongPage q={page.q} page={page.page} pages={page.pages} /> : null}
              </OsmPage>
            </ScaledPreview>
          </div>
        );
      })}
    </div>
  );
}

function roman(n: number) {
  return ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"][n - 1] ?? String(n);
}

function CoverPage({
  logo,
  examTitle,
  subject,
  klass,
  shift,
  school,
}: {
  logo: string | null;
  examTitle: string;
  subject: string;
  klass: string;
  shift: "Morning" | "Evening";
  school: string;
}) {
  return (
    <div className="text-black">
      <div className="text-center">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="mx-auto mb-1 h-12 object-contain" />
        ) : null}
        <p className="text-sm font-semibold">{school}</p>
        <p className="text-base font-bold">{examTitle}</p>
        <div className="mx-auto mt-1 inline-block border-2 border-black px-6 py-1 text-xl font-black tracking-[0.2em]">
          {subject.toUpperCase()}
        </div>
        <p className="mt-1 text-sm font-semibold">{klass}</p>
        <p className="text-sm font-black">PRACTICE E-SHEET (ANSWER BOOK)</p>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold">
        <span>Date:</span>
        <span className="text-center">
          <DigitBoxes count={2} />
          <span className="block text-[9px] tracking-[0.4em]">D D</span>
        </span>
        <span>|</span>
        <span className="text-center">
          <DigitBoxes count={2} />
          <span className="block text-[9px] tracking-[0.4em]">M M</span>
        </span>
        <span>|</span>
        <span className="text-center">
          <DigitBoxes count={4} />
          <span className="block text-[9px] tracking-[0.35em]">Y Y Y Y</span>
        </span>
        <span className="ml-3 inline-flex items-center gap-2">
          Morning (M) <Bubble label={shift === "Morning" ? "●" : ""} />
          Evening (E) <Bubble label={shift === "Evening" ? "●" : ""} />
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="border-2 border-black p-2">
          <p className="text-center text-xs font-black">Roll No.</p>
          <DigitBoxes count={8} />
          <OmGrid cols={8} />
        </div>
        <div className="border-2 border-black p-2">
          <p className="text-center text-xs font-black">Paper Code</p>
          <DigitBoxes count={4} />
          <OmGrid cols={4} />
        </div>
        <div className="border-2 border-black p-2 text-[10px] leading-4">
          <p className="text-center text-xs font-black">INSTRUCTIONS</p>
          <ul className="mt-1 list-disc pl-4">
            <li>Use a blue or black ball pen only</li>
            <li>Fill each bubble fully and darkly</li>
            <li>Write your roll number only on this page</li>
            <li>Write each answer in the space for that question</li>
            <li>Write only inside the margins of each page</li>
            <li>Do not fold, tear or remove any page</li>
          </ul>
          <p className="mt-2 font-bold">Correct: ● &nbsp; Wrong: ⊘ ⊗ ◐</p>
          <div className="font-urdu mt-2 text-right" dir="rtl">
            <p>صرف نیلا یا کالا بال پوائنٹ استعمال کریں۔</p>
            <p>ہر سوال کا جواب اسی کے لیے دی گئی جگہ پر لکھیں۔</p>
            <p>حاشیے سے باہر کچھ نہ لکھیں۔</p>
          </div>
        </div>
      </div>

      <table className="mt-3 w-full border-collapse text-xs">
        <tbody>
          {["Name:", "Father's Name:", "Roll Number (in words):", "Class and Section:", "Signature of Candidate:", "Signature of Invigilator:"].map((label) => (
            <tr key={label}>
              <td className="w-48 border-2 border-black px-2 py-2 font-bold">{label}</td>
              <td className="border-2 border-black px-2 py-2">&nbsp;</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function McqMarksPage({ count, options }: { count: number; options: string[] }) {
  const left = Math.ceil(count / 2);
  return (
    <div className="text-black">
      <div className="border-2 border-black p-2">
        <p className="text-center text-sm font-black">Section I: MCQs (fill one bubble for each question)</p>
        <div className="mt-2 grid grid-cols-2 gap-x-6">
          {[0, 1].map((col) => (
            <div key={col} className="space-y-1">
              {Array.from({ length: col === 0 ? left : count - left }).map((_, i) => {
                const n = col === 0 ? i + 1 : left + i + 1;
                return (
                  <div key={n} className="flex items-center gap-2 text-xs font-semibold">
                    <span className="w-6">{n}.</span>
                    {options.map((opt) => (
                      <span key={opt} className="inline-flex items-center gap-0.5">
                        ({opt})<Bubble label="" />
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 border-2 border-black p-2">
        <p className="text-center text-sm font-black">MARKS (for the teacher who checks)</p>
        <div className="mt-2 grid grid-cols-8 gap-1 text-center text-[10px] font-bold">
          {["MCQs", "Q 2", "Q 3", "Q 4", "Q 5", "Q 6", "Q 7", "Total"].map((col) => (
            <div key={col} className="border border-black p-1">
              <div>{col}</div>
              <div className="mx-auto mt-1 h-6 w-8 border border-black" />
              <div className={`mt-1 grid ${col === "Total" ? "grid-cols-3" : "grid-cols-2"} justify-items-center gap-[2px]`}>
                {Array.from({ length: col === "Total" ? 3 : 2 }).map((_, c) => (
                  <div key={c} className="flex flex-col gap-[2px]">
                    {Array.from({ length: 10 }).map((__, n) => (
                      <Bubble key={n} label={String(n)} />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs font-semibold">Checked by (name and signature): ______________________________</p>
      </div>
    </div>
  );
}

function ShortPage({ labels }: { labels: string[] }) {
  return (
    <div className="flex h-[240mm] flex-col gap-3 border-[3px] border-black p-2">
      {labels.map((label) => (
        <div key={label} className="flex min-h-0 flex-1 flex-col border-2 border-black p-2">
          <p className="text-sm font-black">{label}</p>
          <div className="mt-1 flex-1">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="osm-rule" />
            ))}
            <div className="osm-stop" />
          </div>
        </div>
      ))}
    </div>
  );
}

function LongPage({ q, page, pages }: { q: number; page: number; pages: number }) {
  return (
    <div className="h-[240mm] border-[3px] border-black p-3">
      <p className="text-sm font-black">
        Q. No. {q} — Page {page} of {pages}
      </p>
      <div className="mt-2">
        {Array.from({ length: 24 }).map((_, i) => (
          <div key={i} className="osm-rule" />
        ))}
      </div>
    </div>
  );
}

export default function ESheetPage() {
  return (
    <Suspense fallback={<p>Loading e-sheet…</p>}>
      <ESheetInner />
    </Suspense>
  );
}
