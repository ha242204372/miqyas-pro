"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ScaledPreview } from "@/components/ScaledPreview";
import { formatDisplayDate } from "@/lib/academic-dates";
import {
  parseCertificateCsv,
  SAMPLE_CERTIFICATE_CSV,
  SAMPLE_CERTIFICATE_CSV_FILENAME,
  type CertificateRecipient,
} from "@/lib/certificate-csv";
import {
  CERTIFICATE_TEMPLATES,
  defaultCertificateStudio,
  EMPTY_RECIPIENT,
  renderCertificateCitation,
  templateAward,
  type CertificateMedium,
  type CertificateOrientation,
  type CertificateStudio,
  type CertificateTemplateId,
} from "@/lib/certificates";
import { downloadResponseFile, readErrorMessage } from "@/lib/download-file";

export default function CertificatesPage() {
  const [studio, setStudio] = useState<CertificateStudio>(defaultCertificateStudio);
  const [mode, setMode] = useState<"single" | "bulk">("single");
  const [single, setSingle] = useState<CertificateRecipient>(EMPTY_RECIPIENT);
  const [csvText, setCsvText] = useState("");
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("");

  const parsed = useMemo(() => parseCertificateCsv(csvText), [csvText]);
  const recipients = mode === "bulk" ? parsed.recipients : [single];
  const safePage = recipients.length ? Math.min(page, recipients.length - 1) : 0;
  const current = recipients[safePage] ?? EMPTY_RECIPIENT;
  const landscape = studio.orientation === "landscape";

  function updateStudio<K extends keyof CertificateStudio>(key: K, value: CertificateStudio[K]) {
    setStudio((prev) => ({ ...prev, [key]: value }));
  }

  function loadSample() {
    setMode("bulk");
    setCsvText(SAMPLE_CERTIFICATE_CSV);
    setPage(0);
    setMessage("Sample CSV loaded.");
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CERTIFICATE_CSV], { type: "text/csv;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = SAMPLE_CERTIFICATE_CSV_FILENAME;
    link.click();
    URL.revokeObjectURL(href);
  }

  async function onCsvFile(file: File | null) {
    if (!file) return;
    const text = await file.text();
    setMode("bulk");
    setCsvText(text);
    setPage(0);
  }

  async function downloadPdf() {
    if (!recipients.length) {
      setMessage("Add a recipient or load a CSV first.");
      return;
    }
    setMessage("Preparing certificate PDF…");
    const res = await fetch("/api/academic/certificates/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studio, recipients }),
    });
    if (!res.ok) {
      setMessage(await readErrorMessage(res, "Could not download certificates."));
      return;
    }
    await downloadResponseFile(res, "certificates.pdf");
    setMessage("Certificate PDF downloaded.");
  }

  return (
    <div className="space-y-5">
      <div className="no-print">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Academic Suite</p>
        <h1 className="text-2xl font-bold">A4 Certificates Studio</h1>
        <p className="mt-1 text-sm text-[var(--th-text-2)]">
          English, Urdu Nastaleeq, and dual certificates with single-recipient or CSV bulk print.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/resources" className="btn-ghost px-3 py-1.5 text-sm">
            Resources Hub
          </Link>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="no-print glass-panel space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={mode === "single" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setMode("single")}>
              Single recipient
            </button>
            <button type="button" className={mode === "bulk" ? "btn-primary px-3 py-1.5 text-sm" : "btn-ghost px-3 py-1.5 text-sm"} onClick={() => setMode("bulk")}>
              CSV bulk
            </button>
          </div>

          <label className="block text-sm">
            <span className="mb-1 block font-medium">Template</span>
            <select
              className="w-full rounded-xl px-3 py-2"
              value={studio.template}
              onChange={(e) => {
                const template = e.target.value as CertificateTemplateId;
                updateStudio("template", template);
                updateStudio("awardTitle", templateAward(template, studio.medium));
              }}
            >
              {CERTIFICATE_TEMPLATES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Medium</span>
            <select
              className="w-full rounded-xl px-3 py-2"
              value={studio.medium}
              onChange={(e) => {
                const medium = e.target.value as CertificateMedium;
                updateStudio("medium", medium);
                updateStudio("awardTitle", templateAward(studio.template, medium));
              }}
            >
              <option value="en">English</option>
              <option value="ur">Urdu (RTL Nastaleeq)</option>
              <option value="dual">Dual EN + UR</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">School / academy</span>
            <input className="w-full rounded-xl px-3 py-2" value={studio.schoolName} onChange={(e) => updateStudio("schoolName", e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Subtitle / city</span>
            <input className="w-full rounded-xl px-3 py-2" value={studio.subtitle} onChange={(e) => updateStudio("subtitle", e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Award title</span>
            <input className="w-full rounded-xl px-3 py-2" value={studio.awardTitle} onChange={(e) => updateStudio("awardTitle", e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Citation body</span>
            <textarea className="w-full rounded-xl px-3 py-2" rows={3} value={studio.citation} onChange={(e) => updateStudio("citation", e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Date</span>
            <input type="date" className="w-full rounded-xl px-3 py-2" value={studio.date} onChange={(e) => updateStudio("date", e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium">Teacher</span>
              <input className="w-full rounded-xl px-3 py-2" value={studio.teacherLabel} onChange={(e) => updateStudio("teacherLabel", e.target.value)} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium">Principal</span>
              <input className="w-full rounded-xl px-3 py-2" value={studio.principalLabel} onChange={(e) => updateStudio("principalLabel", e.target.value)} />
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Orientation</span>
            <select
              className="w-full rounded-xl px-3 py-2"
              value={studio.orientation}
              onChange={(e) => updateStudio("orientation", e.target.value as CertificateOrientation)}
            >
              <option value="landscape">A4 Landscape</option>
              <option value="portrait">A4 Portrait</option>
            </select>
          </label>

          {mode === "single" ? (
            <div key="single-mode" className="grid gap-2">
              <input className="rounded-xl px-3 py-2" placeholder="Student name" value={single.name} onChange={(e) => setSingle({ ...single, name: e.target.value })} />
              <input className="rounded-xl px-3 py-2" placeholder="Roll no." value={single.rollNo} onChange={(e) => setSingle({ ...single, rollNo: e.target.value })} />
              <input className="rounded-xl px-3 py-2" placeholder="Class" value={single.className} onChange={(e) => setSingle({ ...single, className: e.target.value })} />
              <input className="rounded-xl px-3 py-2" placeholder="Position" value={single.position} onChange={(e) => setSingle({ ...single, position: e.target.value })} />
              <input className="rounded-xl px-3 py-2" placeholder="Remarks" value={single.remarks} onChange={(e) => setSingle({ ...single, remarks: e.target.value })} />
            </div>
          ) : (
            <div key="bulk-mode" className="space-y-2">
              <input key="csv-file-input" type="file" accept=".csv,text/csv" onChange={(e) => onCsvFile(e.target.files?.[0] ?? null)} />
              <textarea
                className="w-full rounded-xl px-3 py-2 font-mono text-xs"
                rows={6}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setPage(0);
                }}
                placeholder="name,rollNo,className,position,remarks"
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-primary px-3 py-1.5 text-sm" onClick={loadSample}>
                  Load Sample CSV
                </button>
                <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={downloadSample}>
                  Download Sample CSV
                </button>
              </div>
              <p className="text-xs text-[var(--th-text-2)]">
                {parsed.rowCount} recipients · {parsed.skippedBlank} blank line{parsed.skippedBlank === 1 ? "" : "s"} skipped
                {parsed.errors.length ? ` · ${parsed.errors[0]}` : ""}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={safePage <= 0}>
              Previous
            </button>
            <span className="text-sm">
              {recipients.length ? `${safePage + 1} / ${recipients.length}` : "0 / 0"}
            </span>
            <button
              type="button"
              className="btn-ghost px-3 py-1.5 text-sm"
              onClick={() => setPage((value) => Math.min(recipients.length - 1, value + 1))}
              disabled={safePage >= recipients.length - 1}
            >
              Next
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary px-3 py-2 text-sm" onClick={() => window.print()}>
              Print A4 (All Certificates)
            </button>
            <button type="button" className="btn-ghost px-3 py-2 text-sm" onClick={downloadPdf}>
              Download Bulk PDF
            </button>
          </div>
          {message ? <p className="text-sm">{message}</p> : null}
        </div>

        <div>
          <div className="no-print">
            <ScaledPreview landscape={landscape}>
              <CertificateSheet studio={studio} recipient={current} />
            </ScaledPreview>
          </div>
          <div className="hidden print:block">
            {recipients.map((recipient, index) => (
              <div key={`${recipient.rollNo}-${recipient.name}-${index}`} className={index ? "print-break" : ""}>
                <CertificateSheet studio={studio} recipient={recipient} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function CertificateSheet({ studio, recipient }: { studio: CertificateStudio; recipient: CertificateRecipient }) {
  const landscape = studio.orientation === "landscape";
  const rtl = studio.medium === "ur";
  return (
    <section className={`${landscape ? "a4-sheet-landscape" : "a4-sheet"} bg-white p-8 text-black`}>
      <div className={`flex ${landscape ? "min-h-[180mm]" : "min-h-[260mm]"} flex-col justify-between border-4 border-black p-8`}>
        <div className="text-center">
          <p className="text-2xl font-black">{studio.schoolName}</p>
          <p className="mt-1 text-sm">{studio.subtitle}</p>
          <p className="mt-6 text-xl font-bold">{studio.awardTitle}</p>
          {studio.medium !== "en" ? (
            <p className="font-urdu mt-2 text-lg" dir="rtl">
              {templateAward(studio.template, "ur")}
            </p>
          ) : null}
        </div>
        <div className="text-center" dir={rtl ? "rtl" : "ltr"}>
          <p className={`text-3xl font-black ${rtl || studio.medium === "dual" ? "font-urdu" : ""}`}>{recipient.name}</p>
          <p className="mt-3 text-sm">
            {[recipient.className, recipient.rollNo ? `Roll No. ${recipient.rollNo}` : "", recipient.position].filter(Boolean).join(" · ")}
          </p>
          <p className={`mx-auto mt-4 max-w-xl text-sm ${rtl ? "font-urdu" : ""}`}>{renderCertificateCitation(studio, recipient)}</p>
          {studio.medium === "dual" ? (
            <p className="font-urdu mx-auto mt-2 max-w-xl text-sm" dir="rtl">
              {renderCertificateCitation({ ...studio, medium: "ur" }, recipient)}
            </p>
          ) : null}
          {recipient.remarks ? <p className="mt-2 text-xs">{recipient.remarks}</p> : null}
        </div>
        <div className="flex items-end justify-between text-sm">
          <p className="border-t border-black pt-1">{studio.teacherLabel}</p>
          <p>{formatDisplayDate(studio.date)}</p>
          <p className="border-t border-black pt-1">{studio.principalLabel}</p>
        </div>
      </div>
    </section>
  );
}
