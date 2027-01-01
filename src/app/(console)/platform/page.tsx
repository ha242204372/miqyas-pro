"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import "@/app/gap-screens.css";

type Academy = {
  id: string;
  name: string;
  adminEmail: string | null;
  createdAt: string;
  status: string;
  trialEndsAt: string | null;
};

export default function PlatformAcademiesPage() {
  const [role, setRole] = useState<string | null>(null);
  const [rows, setRows] = useState<Academy[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/auth/me").then((res) => res.json()).then((data) => setRole(data.user?.role ?? null));
  }, []);

  useEffect(() => {
    if (role !== "platform") return;
    fetch("/api/platform/academies")
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) {
          setMessage(data.error ?? "Could not load academies.");
          return;
        }
        setRows(data.academies ?? []);
      })
      .catch(() => setMessage("Could not load academies."));
  }, [role]);

  if (role && role !== "platform") {
    return <div className="gap"><div className="notice warn"><div><b>Platform admin only</b><p>The academy list is for the Miqyas platform admin.</p></div></div></div>;
  }

  return (
    <div className="gap stack">
      <div>
        <span className="kicker">Platform</span>
        <h1 className="h1">Academies</h1>
        <p className="sub">New self-serve academies appear here with trial status. Confirm payments on the payments page.</p>
      </div>
      <p><Link href="/platform/payments" className="btn">Confirm payments</Link></p>
      {message ? <p className="sub" role="alert">{message}</p> : null}
      <div className="card report-table" style={{ overflowX: "auto" }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>Name</th>
              <th>Admin email</th>
              <th>Created</th>
              <th>Status</th>
              <th>Trial end</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td><b>{row.name}</b></td>
                <td>{row.adminEmail ?? "—"}</td>
                <td>{new Date(row.createdAt).toLocaleString()}</td>
                <td>{row.status === "trial" ? "Trial" : row.status === "payment_pending" ? "Payment pending" : "Active"}</td>
                <td>{row.trialEndsAt ? new Date(row.trialEndsAt).toLocaleDateString() : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="sub">No academies yet.</p> : null}
      </div>
      <div className="report-cards">
        {rows.map((row) => (
          <div key={row.id} className="card">
            <b>{row.name}</b>
            <p className="sub">{row.adminEmail ?? "—"}</p>
            <p className="sub">{new Date(row.createdAt).toLocaleString()}</p>
            <p className="sub">{row.status === "trial" ? "Trial" : row.status === "payment_pending" ? "Payment pending" : "Active"} · Trial end {row.trialEndsAt ? new Date(row.trialEndsAt).toLocaleDateString() : "—"}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
