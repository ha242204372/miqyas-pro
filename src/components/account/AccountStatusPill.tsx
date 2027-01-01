"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type StatusPayload = {
  account: {
    status: "trial" | "payment_pending" | "active";
    daysLeft: number | null;
  };
  role: string;
  canUpgrade: boolean;
};

export function AccountStatusPill() {
  const [data, setData] = useState<StatusPayload | null>(null);

  useEffect(() => {
    fetch("/api/billing/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => setData(json))
      .catch(() => setData(null));
  }, []);

  if (!data?.account) return null;
  const status = data.account.status;
  const label =
    status === "trial"
      ? `Trial · ${data.account.daysLeft ?? "—"} days left`
      : status === "payment_pending"
        ? "Payment pending"
        : "Active";

  return (
    <span className={`statuspill ${status}`} aria-label={`Account status: ${label}`}>
      <span className="dot" />
      <span className="statuspill-full">{label}</span>
      <span className="statuspill-short">{status === "trial" ? `Trial · ${data.account.daysLeft ?? "—"}d` : status === "payment_pending" ? "Pending" : "Active"}</span>
      {status !== "active" && data.canUpgrade ? (
        <Link href="/upgrade">{status === "trial" ? "Upgrade" : "View"}</Link>
      ) : null}
    </span>
  );
}
