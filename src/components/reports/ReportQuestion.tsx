"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";

export function ReportQuestionButton({
  questionId,
  stem,
  meta,
  sourceScreen,
}: {
  questionId: string;
  stem: string;
  meta?: string;
  sourceScreen: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="reportbtn" onClick={() => setOpen(true)}>
        Report this question
      </button>
      {open ? (
        <ReportDialog
          questionId={questionId}
          stem={stem}
          meta={meta}
          sourceScreen={sourceScreen}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

export function ReportDialog({
  questionId,
  stem,
  meta,
  sourceScreen,
  onClose,
}: {
  questionId: string;
  stem: string;
  meta?: string;
  sourceScreen: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>("wrong_answer");
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    const res = await fetch("/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ questionId, sourceScreen, reason, details }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not send the report.");
      return;
    }
    setSent(true);
  }

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="gap">
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Report this question"
        onClick={(event) => event.stopPropagation()}
      >
        {sent ? (
          <>
            <h2 className="h2">Thanks, your report was sent</h2>
            <p className="sub">The academy admin will check this question. You can keep working; nothing on your paper changes.</p>
            <div className="racts" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn primary" onClick={onClose}>Back to questions</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="h2">Report this question</h2>
              <p className="sub">“{stem}”{meta ? ` · ${meta}` : ""}</p>
            </div>
            <div className="reasons" role="group" aria-label="What is wrong?">
              {REPORT_REASONS.map((item) => (
                <button type="button" key={item.id} aria-pressed={reason === item.id} onClick={() => setReason(item.id)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="field">
              <label htmlFor="report-details">Details (optional)</label>
              <textarea id="report-details" className="inp" rows={3} placeholder="Tell us what should change" value={details} onChange={(event) => setDetails(event.target.value)} />
            </div>
            {error ? <p className="sub">{error}</p> : null}
            <div className="racts" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy} onClick={submit}>Send report</button>
            </div>
          </>
        )}
      </div>
    </div>
    </div>,
    document.body,
  );
}
