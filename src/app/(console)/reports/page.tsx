"use client";

import { useEffect, useState } from "react";
import { reasonLabel } from "@/lib/report-reasons";
import "@/app/gap-screens.css";

type ReportRow = {
  id: string;
  stem: string;
  sourceScreen: string;
  reason: string;
  role: string;
  reporterName: string;
  createdAt: string;
  status: string;
};

export default function ReportsPage() {
  const [role, setRole] = useState<string | null>(null);
  const [filter, setFilter] = useState("open");
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [message, setMessage] = useState("");

  async function load(next = filter) {
    const res = await fetch(`/api/reports?status=${next === "all" ? "" : next}`);
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Could not load reports.");
      setReports([]);
      return;
    }
    setReports(data.reports ?? []);
  }

  useEffect(() => {
    fetch("/api/auth/me").then((res) => res.json()).then((data) => setRole(data.user?.role ?? null));
  }, []);

  useEffect(() => {
    if (role === "admin" || role === "sub_admin") load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, filter]);

  async function resolve(id: string, status: "fixed" | "dismissed") {
    const res = await fetch(`/api/reports/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) load(filter);
  }

  if (role && role !== "admin" && role !== "sub_admin") {
    return (
      <div className="gap">
        <div className="notice"><div><b>{role === "teacher" ? "Teacher view" : "Student view"}</b><p>The report review list is for admins only. You can still report a question from the bank or builder.</p></div></div>
      </div>
    );
  }

  const counts = {
    open: reports.filter((row) => row.status === "open").length,
  };

  return (
    <div className="gap stack">
      <div>
        <span className="kicker">Admin · Question reports</span>
        <h1 className="h1">Reported questions</h1>
        <p className="sub">Reports for your academy only.</p>
      </div>
      <div className="seg" role="group" aria-label="Filter reports">
        {["open", "fixed", "dismissed", "all"].map((item) => (
          <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)}>
            {item[0].toUpperCase() + item.slice(1)}
          </button>
        ))}
      </div>
      {message ? <p className="sub">{message}</p> : null}
      <div className="card report-list" style={{ padding: 0 }}>
        <div className="report-cards" style={{ padding: 12 }}>
          {reports.length === 0 ? <p className="sub">No reports in this view.</p> : null}
          {reports.map((row) => (
            <div key={row.id} className="row" style={{ gridTemplateColumns: "1fr" }}>
              <b>{row.stem}</b>
              <span className="sub">{reasonLabel(row.reason)} · {row.sourceScreen} · {row.role} · {row.reporterName} · {new Date(row.createdAt).toLocaleString()}</span>
              <span className={"chip " + (row.status === "open" ? "pending" : row.status === "fixed" ? "active" : "")}>{row.status}</span>
              {row.status === "open" ? (
                <span className="racts">
                  <button type="button" className="btn small primary" onClick={() => resolve(row.id, "fixed")}>Fix question</button>
                  <button type="button" className="btn small" onClick={() => resolve(row.id, "dismissed")}>Dismiss</button>
                </span>
              ) : null}
            </div>
          ))}
        </div>
        <table className="tbl report-table">
          <thead>
            <tr><th>Question</th><th>Reported from</th><th>Reason</th><th>Reported by</th><th>When</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            {reports.map((row) => (
              <tr key={row.id}>
                <td><b>{row.stem}</b></td>
                <td>{row.sourceScreen}</td>
                <td>{reasonLabel(row.reason)}</td>
                <td>{row.role} · {row.reporterName}</td>
                <td>{new Date(row.createdAt).toLocaleString()}</td>
                <td><span className={"chip " + (row.status === "open" ? "pending" : row.status === "fixed" ? "active" : "")}>{row.status}</span></td>
                <td>
                  {row.status === "open" ? (
                    <span className="racts">
                      <button type="button" className="btn small primary" onClick={() => resolve(row.id, "fixed")}>Fix question</button>
                      <button type="button" className="btn small" onClick={() => resolve(row.id, "dismissed")}>Dismiss</button>
                    </span>
                  ) : <span className="sub">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sub">{counts.open} open in this view. Admin sees reports for their own academy only.</p>
    </div>
  );
}
