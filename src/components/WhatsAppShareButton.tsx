"use client";

import { useEffect, useState } from "react";
import {
  buildWhatsAppShareMessage,
  buildWhatsAppShareUrl,
  resolveShareUrl,
  type WhatsAppShareInput,
} from "@/lib/whatsapp-share";

export function WhatsAppShareButton({
  share,
  className = "btn-ghost px-3 py-1.5 text-sm",
}: {
  share: WhatsAppShareInput;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  const href = buildWhatsAppShareUrl(share, origin);
  const message = buildWhatsAppShareMessage(share, origin);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        Share on WhatsApp
      </a>
      <button
        type="button"
        className="btn-ghost px-3 py-1.5 text-sm"
        onClick={async () => {
          try {
            const liveOrigin = origin || window.location.origin;
            await navigator.clipboard.writeText(resolveShareUrl(share.url, liveOrigin) || message);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch {
            setCopied(false);
          }
        }}
      >
        {copied ? "Link copied" : "Copy link"}
      </button>
    </span>
  );
}
