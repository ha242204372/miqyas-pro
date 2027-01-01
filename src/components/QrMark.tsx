"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrMark({ value, size = 72 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let alive = true;
    QRCode.toString(value, { type: "svg", margin: 0, width: size, errorCorrectionLevel: "M" })
      .then((markup) => {
        if (alive) setSvg(markup);
      })
      .catch(() => {
        if (alive) setSvg("");
      });
    return () => {
      alive = false;
    };
  }, [value, size]);

  if (!svg) return <div style={{ width: size, height: size }} aria-hidden />;
  return (
    <div
      className="shrink-0 bg-white p-1"
      style={{ width: size + 8, height: size + 8 }}
      dangerouslySetInnerHTML={{ __html: svg }}
      aria-label="Paper QR code"
    />
  );
}
