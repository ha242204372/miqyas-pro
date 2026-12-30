"use client";

import { useLayoutEffect, useState } from "react";
import {
  buildWhatsAppShareMessage,
  buildWhatsAppShareUrl,
  resolveShareUrl,
  type WhatsAppShareInput,
} from "@/lib/whatsapp-share";

export function WhatsAppShareButton({
  share,
  className = "btn-ghost px-3 py-1.5 text-sm",
  copyClassName = "btn-ghost px-3 py-1.5 text-sm",
  layout = "inline",
}: {
  share: WhatsAppShareInput;
  className?: string;
  copyClassName?: string;
  layout?: "inline" | "menu";
}) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const href = buildWhatsAppShareUrl(share, origin);
  const message = buildWhatsAppShareMessage(share, origin);

  useLayoutEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function copyLink() {
    try {
      const liveOrigin = origin || window.location.origin;
      await navigator.clipboard.writeText(resolveShareUrl(share.url, liveOrigin) || message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  if (layout === "menu") {
    return (
      <>
        <a href={href} target="_blank" rel="noreferrer" className={className} role="menuitem">
          Share on WhatsApp
        </a>
        <button type="button" className={copyClassName} role="menuitem" onClick={copyLink}>
          {copied ? "Link copied" : "Copy link"}
        </button>
      </>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        Share on WhatsApp
      </a>
      <button type="button" className={copyClassName} onClick={copyLink}>
        {copied ? "Link copied" : "Copy link"}
      </button>
    </span>
  );
}
