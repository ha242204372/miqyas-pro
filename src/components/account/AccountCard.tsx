"use client";

import Link from "next/link";
import { StatusTrack } from "@/components/account/StatusTrack";
import { PLACEHOLDER_TAG } from "@/lib/pilot-pricing";

type Account = {
  status: "trial" | "payment_pending" | "active";
  daysLeft: number | null;
  trialEndsAt: string | null;
  paymentSubmittedAt: string | null;
  activatedAt: string | null;
  plan: string;
  renewsAt: string | null;
  pricing: {
    trialDays: number | null;
    renewal: string | null;
    confirmationTime: string | null;
  };
};

export function AccountCard({ account, role }: { account: Account; role: string }) {
  const at = account.status === "trial" ? 0 : account.status === "payment_pending" ? 1 : 2;
  const chip =
    account.status === "trial"
      ? `Trial · ${account.daysLeft ?? "—"} days left`
      : account.status === "payment_pending"
        ? "Payment pending"
        : "Active";
  const admin = role === "admin" || role === "sub_admin";

  return (
    <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <h2 className="h2">Account</h2>
        <span className={"chip " + account.status}><span className="dot" />{chip}</span>
      </div>
      <StatusTrack at={at as 0 | 1 | 2} />
      {account.status === "trial" ? (
        <p className="sub">
          Trial ends on <b>{account.trialEndsAt ? new Date(account.trialEndsAt).toLocaleDateString() : "—"}</b>. Trial length and limits:{" "}
          {account.pricing.trialDays === null ? <span className="ph">{PLACEHOLDER_TAG}</span> : `${account.pricing.trialDays} days`}.
          Your imported bank stays viewable after the trial ends.
        </p>
      ) : null}
      {account.status === "payment_pending" ? (
        <p className="sub">
          We received your payment details{account.paymentSubmittedAt ? ` on ${new Date(account.paymentSubmittedAt).toLocaleString()}` : ""}.
          Expected confirmation: {account.pricing.confirmationTime ? account.pricing.confirmationTime : <span className="ph">{PLACEHOLDER_TAG}</span>}.
          The moment it is confirmed, this account turns Active.
        </p>
      ) : null}
      {account.status === "active" ? (
        <p className="sub">
          Active{account.activatedAt ? ` since ${new Date(account.activatedAt).toLocaleString()}` : ""}, as soon as payment was confirmed.
          Plan: {account.plan}. Renews {account.renewsAt ? new Date(account.renewsAt).toLocaleDateString() : <span className="ph">{PLACEHOLDER_TAG}</span>}.
        </p>
      ) : null}
      {admin && account.status !== "active" ? (
        <div className="racts">
          <Link className="btn primary" href="/upgrade">{account.status === "trial" ? "Upgrade now" : "View payment details"}</Link>
          <Link className="btn" href="/pricing">Pricing</Link>
        </div>
      ) : null}
      {role === "teacher" && account.status !== "active" ? (
        <div className="notice info"><div><b>Ask your academy admin to upgrade</b><p>Teachers see the status but cannot change billing.</p></div></div>
      ) : null}
      {role === "student" ? (
        <div className="notice"><div><b>Student view</b><p>Students see the academy status only. No upgrade, payment or pricing controls.</p></div></div>
      ) : null}
    </div>
  );
}
