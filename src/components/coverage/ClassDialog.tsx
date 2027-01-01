"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { lockPageScroll } from "@/lib/scroll-lock";

const FOCUSABLE = "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])";

export type ClassFormValue = {
  label: string;
  level: string;
  customLevel: string;
  board: string;
};

export function ClassDialog({
  title,
  submitLabel,
  initial,
  trigger,
  onClose,
  onSubmit,
}: {
  title: string;
  submitLabel: string;
  initial?: Partial<ClassFormValue>;
  trigger?: HTMLElement | null;
  onClose: () => void;
  onSubmit: (value: ClassFormValue) => Promise<string | null>;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [level, setLevel] = useState(initial?.level ?? "9");
  const [customLevel, setCustomLevel] = useState(initial?.customLevel ?? "");
  const [board, setBoard] = useState(initial?.board ?? "Punjab");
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
  }, [trigger]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const message = await onSubmit({ label, level, customLevel, board });
    setBusy(false);
    if (message) setError(message);
  }

  return createPortal(
    <div className="gap">
    <div className="overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="class-dialog-title"
        style={{ borderTopColor: "var(--navy)", maxHeight: "calc(100vh - 40px)", overflow: "auto" }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="class-dialog-title" className="h2">{title}</h2>
        <form className="stack" onSubmit={submit}>
          {error ? <div className="notice warn" role="alert"><div><b>{error}</b></div></div> : null}
          <div className="field">
            <label htmlFor="class-label">Class label</label>
            <input id="class-label" className="inp" value={label} onChange={(event) => setLabel(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="class-level">Level</label>
            <select id="class-level" className="inp" value={level} onChange={(event) => setLevel(event.target.value)}>
              <option value="9">Class 9</option>
              <option value="10">Class 10</option>
              <option value="11">Class 11</option>
              <option value="12">Class 12</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          {level === "custom" ? (
            <div className="field">
              <label htmlFor="class-custom-level">Custom level</label>
              <input id="class-custom-level" className="inp" value={customLevel} onChange={(event) => setCustomLevel(event.target.value)} required />
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="class-board">Board</label>
            <input id="class-board" className="inp" value={board} onChange={(event) => setBoard(event.target.value)} />
          </div>
          <div className="racts">
            <button type="submit" className="btn primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </div>
    </div>
    </div>,
    document.body,
  );
}
