"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import type { WhatsAppShareInput } from "@/lib/whatsapp-share";

type PaperActionsMenuProps = {
  share: WhatsAppShareInput;
  onWord: () => void;
  onBundle: () => void;
  printHref: string;
  onPublish: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function PaperActionsMenu({
  share,
  onWord,
  onBundle,
  printHref,
  onPublish,
  onDuplicate,
  onDelete,
}: PaperActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  function placeMenu() {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const width = 280;
    const left = Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8);
    const estimatedHeight = 360;
    const below = rect.bottom + 8;
    const top = below + estimatedHeight > window.innerHeight - 8 ? Math.max(8, rect.top - estimatedHeight - 8) : below;
    setCoords({ top, left });
  }

  useEffect(() => {
    if (!open) return;
    placeMenu();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("resize", placeMenu);
    window.addEventListener("scroll", placeMenu, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("scroll", placeMenu, true);
    };
  }, [open]);

  const itemClass = "paper-menu-item";

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn-ghost px-3 py-1.5"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((value) => !value);
          queueMicrotask(placeMenu);
        }}
      >
        More ▾
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="More paper actions"
              className="paper-actions-menu"
              style={{ top: coords.top, left: coords.left }}
            >
              <p className="paper-menu-label">Export</p>
              <button type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); onWord(); }}>
                Editable Word (.docx)
              </button>
              <button type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); onBundle(); }}>
                Full Bundle (Sets A–D + Keys + OMR)
              </button>
              <a href={printHref} target="_blank" rel="noreferrer" role="menuitem" className={itemClass} onClick={() => setOpen(false)}>
                Print A4
              </a>

              <p className="paper-menu-label">Share & Mock</p>
              <WhatsAppShareButton share={share} layout="menu" className={itemClass} copyClassName={itemClass} />
              <button type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); onPublish(); }}>
                Publish mock
              </button>

              <div className="paper-menu-divider" />
              <p className="paper-menu-label">Manage</p>
              <button type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); onDuplicate(); }}>
                Duplicate
              </button>
              <button
                type="button"
                role="menuitem"
                className={`${itemClass} paper-menu-danger`}
                onClick={() => {
                  setOpen(false);
                  onDelete();
                }}
              >
                Delete
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
