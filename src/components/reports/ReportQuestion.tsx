"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { REPORT_REASONS, type ReportReason } from "@/lib/report-reasons";
import { lockPageScroll } from "@/lib/scroll-lock";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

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
  const triggerRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={triggerRef} type="button" className="reportbtn" onClick={() => setOpen(true)}>
        Report this question
      </button>
      {open ? (
        <ReportDialog
          questionId={questionId}
          stem={stem}
          meta={meta}
          sourceScreen={sourceScreen}
          trigger={triggerRef.current}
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
  trigger,
  onClose,
}: {
  questionId: string;
  stem: string;
  meta?: string;
  sourceScreen: string;
  trigger?: HTMLElement | null;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason>("wrong_answer");
  const [details, setDetails] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    lastFocus.current = trigger ?? (document.activeElement as HTMLElement | null);
    const root = dialogRef.current;
    const items = () => [...(root?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => !el.hasAttribute("disabled"));
    items()[0]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = items();
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    const unlock = lockPageScroll({
      documentElement: document.documentElement,
      body: document.body,
      innerWidth: window.innerWidth,
      direction: getComputedStyle(document.documentElement).direction,
    });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unlock();
      (trigger ?? lastFocus.current)?.focus();
    };
  }, [trigger, sent]);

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
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        {sent ? (
          <>
            <h2 className="h2" id="report-dialog-title">Thanks, your report was sent</h2>
            <p className="sub">The academy admin will check this question. You can keep working; nothing on your paper changes.</p>
            <div className="racts" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn primary" onClick={onClose}>Back to questions</button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="h2" id="report-dialog-title">Report this question</h2>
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
