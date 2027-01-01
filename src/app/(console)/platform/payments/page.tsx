"use client";

import { useEffect, useState } from "react";
import "@/app/gap-screens.css";

type Pending = {
  id: string;
  name: string;
  city: string;
  plan: string;
  paymentReference: string | null;
  paymentAmount: string | null;
  paymentSubmittedAt: string | null;
};

export default function PlatformPaymentsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [rows, setRows] = useState<Pending[]>([]);
  const [message, setMessage] = useState("");

  async function load() {
    const res = await fetch("/api/billing/pending");
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Could not load payments.");
      return;
    }
    setRows(data.institutes ?? []);
  }

  useEffect(() => {
    fetch("/api/auth/me").then((res) => res.json()).then((data) => setRole(data.user?.role ?? null));
  }, []);

  useEffect(() => {
    if (role === "platform") load();
  }, [role]);

  async function confirm(id: string) {
    const res = await fetch("/api/billing/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ instituteId: id }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Could not confirm payment.");
      return;
    }
    setMessage(`${data.account.name} is Active.`);
    load();
  }

  if (role && role !== "platform") {
    return <div className="gap"><div className="notice warn"><div><b>Platform admin only</b><p>Payment confirmation is for the Miqyas platform admin.</p></div></div></div>;
  }

  return (
    <div className="gap stack">
      <div>
        <span className="kicker">Platform</span>
        <h1 className="h1">Confirm payments</h1>
        <p className="sub">Confirming a payment sets the academy Active immediately.</p>
      </div>
      {message ? <p className="sub">{message}</p> : null}
      {rows.length === 0 ? <p className="sub">No payments are waiting.</p> : null}
      {rows.map((row) => (
        <div key={row.id} className="card" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div>
            <b>{row.name}</b>
            <p className="sub">{row.city} · {row.plan} · {row.paymentReference} · {row.paymentAmount}</p>
          </div>
          <button type="button" className="btn primary" onClick={() => confirm(row.id)}>Confirm payment</button>
        </div>
      ))}
    </div>
  );
}
