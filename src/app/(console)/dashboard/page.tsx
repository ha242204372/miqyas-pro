"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { PaperDeck3D, WorldBackdrop } from "@/components/command/World";
import type { DashboardData } from "@/lib/dashboard-data";
import { AccountStatusPill } from "@/components/account/AccountStatusPill";
import { AccountCard } from "@/components/account/AccountCard";
import { GuideResumeChip, SetupGuide } from "@/components/guide/SetupGuide";
import "@/app/command-centre.css";
import "@/app/gap-screens.css";

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    const onChange = () => setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function CountUp({ value }: { value: number }) {
  return <span>{value.toLocaleString("en-US")}</span>;
}

function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== "mouse") return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      el.style.transform = `perspective(900px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 5).toFixed(2)}deg) translateZ(6px)`;
    });
  }
  return (
    <div ref={ref} className={"tilt panel " + (className ?? "")} onPointerMove={onMove} onPointerLeave={() => { if (ref.current) ref.current.style.transform = ""; }}>
      {children}
    </div>
  );
}

function questionWord(count: number) {
  return count === 1 ? "1 question" : `${count} questions`;
}

function collapseImports(rows: DashboardData["recentImports"]) {
  const grouped = new Map<string, DashboardData["recentImports"][number] & { copies: number }>();
  for (const row of rows) {
    const current = grouped.get(row.fileName);
    if (!current) grouped.set(row.fileName, { ...row, copies: 1 });
    else {
      current.copies += 1;
      current.rowCount += row.rowCount;
    }
  }
  return [...grouped.values()].slice(0, 5);
}

function AreaChart({ data, rtl, label }: { data: number[]; rtl: boolean; label: string }) {
  const W = 640, H = 200, P = 12;
  const max = Math.max(...data, 1) * 1.15;
  const pts = data.map((value, index) => {
    const x0 = P + (index * (W - 2 * P)) / Math.max(1, data.length - 1);
    const x = rtl ? W - x0 : x0;
    const y = H - P - (value / max) * (H - 2 * P);
    return [x, y] as const;
  });
  const line = pts.map((point, index) => (index ? "L" : "M") + point[0].toFixed(1) + " " + point[1].toFixed(1)).join(" ");
  const area = line + " L" + pts[pts.length - 1][0].toFixed(1) + " " + (H - P) + " L" + pts[0][0].toFixed(1) + " " + (H - P) + " Z";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={label}>
      <defs>
        <linearGradient id="mqarea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#00c2a8" stopOpacity="0.35" />
          <stop offset="1" stopColor="#00c2a8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1={P} x2={P} y1={P} y2={H - P} stroke="#233d78" strokeWidth="1.5" />
      <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="#233d78" strokeWidth="1.5" />
      {[0.25, 0.5, 0.75].map((g) => (
        <line key={g} x1={P} x2={W - P} y1={P + g * (H - 2 * P)} y2={P + g * (H - 2 * P)} stroke="#d6dfec" strokeDasharray="4 6" />
      ))}
      <path className="fadein" d={area} fill="url(#mqarea)" />
      <path className="draw" d={line} fill="none" stroke="#233d78" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((point, index) => (
        <circle key={index} cx={point[0]} cy={point[1]} r={index === pts.length - 1 ? 6 : 3.5} fill={index === pts.length - 1 ? "#ff7d6b" : "#fff"} stroke="#233d78" strokeWidth="2" />
      ))}
    </svg>
  );
}

function Ring({ parts }: { parts: { label: string; v: number; color: string }[] }) {
  const total = parts.reduce((sum, part) => sum + part.v, 0);
  const R = 46, C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label="Import sources">
      <circle cx="60" cy="60" r={R} fill="none" stroke="#e5ebf6" strokeWidth="14" />
      {total
        ? parts.map((part) => {
            const len = (part.v / total) * C;
            const node = (
              <circle key={part.label} className="fadein" cx="60" cy="60" r={R} fill="none" stroke={part.color} strokeWidth="14" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 60 60)" />
            );
            offset += len;
            return node;
          })
        : null}
      <text x="60" y="57" textAnchor="middle" fontSize="20" fontWeight="700" fill="#172c56">{total}</text>
      <text x="60" y="74" textAnchor="middle" fontSize="10" fill="#455568">imports</text>
    </svg>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("Class 9");
  const [rtl, setRtl] = useState(false);
  const [lang, setLang] = useState<"en" | "ar" | "ur">("en");
  const [account, setAccount] = useState<{
    status: "trial" | "payment_pending" | "active";
    daysLeft: number | null;
    trialEndsAt: string | null;
    paymentSubmittedAt: string | null;
    activatedAt: string | null;
    plan: string;
    renewsAt: string | null;
    pricing: { trialDays: number | null; renewal: string | null; confirmationTime: string | null };
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem("miqyas-lang");
    if (stored === "ar" || stored === "ur" || stored === "en") {
      setLang(stored);
      setRtl(stored !== "en");
    }
    fetch("/api/dashboard", { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Failed to load dashboard");
        setData(json);
      })
      .catch((err) => setError(err.message));
    fetch("/api/billing/status", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => setAccount(json.account ?? null))
      .catch(() => setAccount(null));
  }, []);

  const months = useMemo(() => {
    const labels: string[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      labels.push(date.toLocaleString("en-US", { month: "short" }));
    }
    return labels;
  }, []);

  const series = useMemo(() => {
    if (!data) return months.map(() => 0);
    const now = new Date();
    return months.map((_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (6 - index), 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      return data.chart
        .filter((row) => row.month === key)
        .filter((row) => (filter === "GCC" ? !["ptb", "fbise", "kpk", "sindh"].includes(row.curriculum) : row.grade === filter))
        .reduce((sum, row) => sum + row.value, 0);
    });
  }, [data, filter, months]);

  useEffect(() => {
    if (!menuOpen) return;
    const panel = menuRef.current;
    const button = menuButtonRef.current;
    const items = () => [...(panel?.querySelectorAll<HTMLElement>("a, button") ?? [])];
    items()[0]?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        button?.focus();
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
    document.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const previous = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: document.body.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverscroll: document.body.style.overscrollBehavior,
    };
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    html.style.overscrollBehavior = "contain";
    document.body.style.overscrollBehavior = "contain";
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = previous.htmlOverflow;
      document.body.style.overflow = previous.bodyOverflow;
      html.style.overscrollBehavior = previous.htmlOverscroll;
      document.body.style.overscrollBehavior = previous.bodyOverscroll;
    };
  }, [menuOpen]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function chooseLang(next: "en" | "ar" | "ur") {
    setLang(next);
    setRtl(next !== "en");
    window.localStorage.setItem("miqyas-lang", next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "en" ? "ltr" : "rtl";
  }

  if (error) return <p className="mq" style={{ padding: 24 }}>{error}</p>;
  if (!data) return <p className="mq" style={{ padding: 24 }}>Loading live metrics…</p>;

  const student = data.role === "student";
  const teacher = data.role === "teacher";
  const nav = student
    ? [["Dashboard", "/dashboard"], ["Mock Exams", "/mock"], ["Free Practice", "/practice"], ["Results", "/dashboard#student-results"]]
    : [["Dashboard", "/dashboard"], ["Paper Builder", "/builder"], ["Question Bank", "/bank"], ["Mock Exams", "/mock"], ["Import", "/import"]];
  const greet = `Good morning, ${data.name.split(" ")[0]}`;
  const imports = collapseImports(data.recentImports);
  const trend = data.studentResults.map((row) => row.score);

  return (
    <div className="mq world db" dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <WorldBackdrop />
      <header className="top">
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <Link className="brand latin" href="/" dir="ltr" style={{ fontSize: 18 }}>
            <span className="brandmark" style={{ width: 32, height: 32 }}>م</span>
            <span>Miqyas <span style={{ color: "#7fe6d6" }}>Pro</span></span>
          </Link>
          <nav className="nav latin" dir="ltr" aria-label="Main">
            {nav.map(([label, href]) => (
              <Link key={label} href={href} aria-current={href === "/dashboard" && label === "Dashboard" ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <button
            ref={menuButtonRef}
            type="button"
            className="menubtn"
            aria-expanded={menuOpen}
            aria-controls="dashboard-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
          </button>
        </div>
        <div className="topr">
          <GuideResumeChip />
          <AccountStatusPill />
          <div className="langpill" role="group" aria-label="Language">
            {(["en", "ar", "ur"] as const).map((item) => (
              <button key={item} type="button" className={lang === item ? "on" : ""} aria-pressed={lang === item} onClick={() => chooseLang(item)}>
                {item.toUpperCase()}
              </button>
            ))}
          </div>
          <button type="button" className="ghost latin" dir="ltr" onClick={logout}>Sign out</button>
          <span className="avatar" aria-hidden="true">{data.name.slice(0, 1).toUpperCase()}</span>
        </div>
      </header>
      {menuOpen ? (
        <button
          type="button"
          className="menubackdrop"
          aria-label="Close menu"
          onClick={() => {
            setMenuOpen(false);
            menuButtonRef.current?.focus();
          }}
        />
      ) : null}
      {menuOpen ? (
        <nav ref={menuRef} id="dashboard-menu" className="menupanel latin" dir="ltr" aria-label="Main">
          {nav.map(([label, href]) => (
            <Link key={label} href={href} aria-current={href === "/dashboard" && label === "Dashboard" ? "page" : undefined} onClick={() => setMenuOpen(false)}>
              {label}
            </Link>
          ))}
          <button type="button" className="ghost" onClick={logout}>Sign out</button>
        </nav>
      ) : null}
      <main className="main">
        <div className="gap" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <SetupGuide />
          {account ? <AccountCard account={account} role={data.role} /> : null}
          {!student ? (
            <div className="card" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <div>
                <span className="kicker">Smart Import</span>
                <h2 className="h2">Import your questions</h2>
                <p className="sub">Word, Excel/CSV and digital PDF first. Scans and photos are Experimental.</p>
              </div>
              <Link className="btn primary" href="/import">Open Import</Link>
            </div>
          ) : null}
        </div>
        <section className="cmd enter">
          <div>
            <div className="k">{student ? "Student study hub" : teacher ? "Teacher command centre" : "Admin command centre"}</div>
            <h1>{greet}</h1>
            <p className="ac">{data.institute.name} · {data.institute.city}, {data.institute.country}</p>
            <div className="herometa">
              <span className="pill statuschip"><span className="dot" />{data.institute.plan.toUpperCase()} plan</span>
              <span className="pill statuschip">{data.metrics.daysRemaining} days left</span>
              {!student ? <span className="pill">Paper quota {data.metrics.quotaUsed} / {data.metrics.quotaMax}</span> : null}
            </div>
            <div className="hcta">
              {!student ? <Link className="hb pri" href="/builder">Create paper</Link> : null}
              {!student ? <Link className="hb sec" href="/import">Import questions <span className="new">NEW</span></Link> : null}
              <Link className={"hb " + (student ? "pri" : "ter")} href="/mock">Start online mock</Link>
              {student ? <Link className="hb sec" href="/practice">Free practice</Link> : null}
            </div>
          </div>
          <PaperDeck3D />
          <div className="strip">
            {student ? (
              <>
                <div className="stp"><span className="live" /><div><b>{data.metrics.openMocks}</b> <span>mocks open</span></div></div>
                <div className="stp"><div><b>{data.studentResults[0] ? `${Math.round(data.studentResults[0].score)}%` : "—"}</b> <span>last result</span></div></div>
                <div className="stp"><div><b>—</b> <span>day streak unavailable</span></div></div>
                <div className="stp"><div><b>{data.runningMocks[0]?.title ?? "—"}</b> <span>next mock</span></div></div>
              </>
            ) : (
              <>
                <div className="stp"><span className="live" /><div><b>{data.metrics.mocksRunning}</b> <span>mocks live now</span></div></div>
                <div className="stp"><div><b>{data.metrics.studentsWriting}</b> <span>students writing</span></div></div>
                <div className="stp"><div><b>{data.metrics.needsFix}</b> <span>questions to fix</span></div></div>
                <div className="stp"><div><b>{data.metrics.quotaUsed}/{data.metrics.quotaMax}</b> <span>paper quota used</span></div></div>
              </>
            )}
          </div>
        </section>

        <div className="bento">
          <Tilt className="stat feat">
            <div className="l"><span>{student ? "Average score" : "Questions in bank"}</span><span className="ic" aria-hidden="true">Q</span></div>
            <div className="v">
              {student ? (data.metrics.averageScore === null ? "—" : <><CountUp value={data.metrics.averageScore} />%</>) : <CountUp value={data.metrics.questions} />}
            </div>
            <div className="d">{student ? (data.metrics.averageScore === null ? "No scored mocks yet" : "Average of your submitted mocks") : "Visible questions in this academy bank"}</div>
          </Tilt>
          {(student
            ? [
                { l: "Mocks attempted", v: data.metrics.mocksAttempted, d: "Submitted attempts", empty: false },
                { l: "Open mocks", v: data.metrics.openMocks, d: "Active for this academy", empty: false },
                { l: "Practice answered", v: 0, d: "No practice history is stored yet", empty: true },
              ]
            : teacher
              ? [
                  { l: "My papers", v: data.metrics.papers, d: "Saved by you", empty: false },
                  { l: "Mocks running", v: data.metrics.mocksRunning, d: "Active mocks", empty: false },
                  { l: "Imports this week", v: data.metrics.importsThisWeek, d: `${data.metrics.needsFix} need review`, empty: false },
                ]
              : [
                  { l: "Papers made", v: data.metrics.papers, d: "Saved papers", empty: false },
                  { l: "Mocks running", v: data.metrics.mocksRunning, d: "Active mocks", empty: false },
                  { l: "Completed attempts", v: data.metrics.completedAttempts, d: "Across all mocks", empty: false },
                ]
          ).map((stat) => (
            <Tilt key={stat.l} className="stat">
              <div className="l"><span>{stat.l}</span></div>
              <div className="v">{stat.empty ? "—" : <CountUp value={stat.v} />}</div>
              <div className="d">{stat.d}</div>
            </Tilt>
          ))}

          <Tilt className={student && trend.length < 2 ? "wide trendcard" : "wide"}>
            <div className="ph2">
              <h3>{student ? "Your score trend" : "Bank growth by month"}</h3>
              {!student ? (
                <div className="seg2" role="group" aria-label="Filter chart">
                  {["Class 9", "Class 10", "GCC"].map((key) => (
                    <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{key}</button>
                  ))}
                </div>
              ) : null}
            </div>
            {student ? (
              trend.length < 2 ? <p className="empty trendempty">Take 2 mocks to see your trend</p> : (
                <>
                  <div className="chart"><AreaChart data={trend} rtl={rtl} label="Your score trend across submitted mocks" /></div>
                  <div className="xl">{trend.map((_, index) => <span key={index}>{index + 1}</span>)}</div>
                </>
              )
            ) : data.empty.chart ? (
              <p className="empty">No questions were added in the last seven months.</p>
            ) : (
              <>
                <div className="chart" key={filter}><AreaChart data={series} rtl={rtl} label="Questions added to the bank by month" /></div>
                <div className="xl">{(rtl ? [...months].reverse() : months).map((month) => <span key={month}>{month}</span>)}</div>
              </>
            )}
          </Tilt>

          <Tilt className="side">
            <div className="ph2">
              <h3>{student ? "Open mocks" : "Recent imports"}</h3>
              <Link className="link" href={student ? "/mock" : "/import"}>{student ? "All mocks" : "History"}</Link>
            </div>
            {!student ? (
              data.empty.imports ? <p className="empty">No imports saved yet.</p> : (
                <div className="ring" style={{ marginBottom: 8 }}>
                  <Ring parts={[
                    { label: "PDF", v: data.importSplit.pdf, color: "#233d78" },
                    { label: "Word / Excel", v: data.importSplit.office, color: "#00c2a8" },
                    { label: "Scan / photo", v: data.importSplit.scan, color: "#ff7d6b" },
                  ]} />
                  <div className="rl">
                    <div><span><i style={{ background: "#233d78" }} />PDF</span><b>{data.importSplit.pdf}</b></div>
                    <div><span><i style={{ background: "#00c2a8" }} />Word / Excel</span><b>{data.importSplit.office}</b></div>
                    <div><span><i style={{ background: "#ff7d6b" }} />Scan / photo</span><b>{data.importSplit.scan}</b></div>
                  </div>
                </div>
              )
            ) : null}
            <div className="list">
              {student ? (
                data.runningMocks.length ? data.runningMocks.map((mock) => (
                  <div className="li" key={mock.id}><span className="fic">M</span><div className="t"><b>{mock.title}</b><span>{mock.durationMinutes} min</span></div><span className="tag run">Open</span></div>
                )) : <p className="empty">No open mocks.</p>
              ) : (
                imports.map((batch) => (
                  <div className="li" key={batch.fileName}><span className="fic">{batch.source === "pdf" ? "PDF" : batch.source === "office" ? "DOC" : "SCN"}</span><div className="t"><b>{batch.fileName}{batch.copies > 1 ? ` ×${batch.copies}` : ""}</b><span>{questionWord(batch.rowCount)}</span></div><span className="tag ok">{batch.status}</span></div>
                ))
              )}
            </div>
          </Tilt>

          <Tilt className="half">
            <div className="ph2" id={student ? "student-results" : undefined}><h3>{student ? "Recent results" : "Recent activity"}</h3></div>
            <div className="list">
              {student ? (
                data.studentResults.length ? data.studentResults.map((row) => (
                  <div className="li" key={row.id}><span className="fic">{Math.round(row.score)}%</span><div className="t"><b>{row.title}</b><span>{row.submittedAt ? new Date(row.submittedAt).toLocaleString() : ""}</span></div></div>
                )) : <p className="empty">No results yet.</p>
              ) : data.recentPapers.length || data.recentImports.length ? (
                <>
                  {data.recentPapers.slice(0, 2).map((paper) => (
                    <div className="li" key={paper.id}><span className="fic">P</span><div className="t"><b>{paper.mine ? "You saved" : "Saved"} “{paper.title}”</b><span>{new Date(paper.createdAt).toLocaleString()}</span></div></div>
                  ))}
                  {imports.slice(0, 2).map((batch) => (
                    <div className="li" key={batch.fileName}><span className="fic">I</span><div className="t"><b>{questionWord(batch.rowCount)} from {batch.fileName}{batch.copies > 1 ? ` ×${batch.copies}` : ""}</b><span>{new Date(batch.createdAt).toLocaleString()}</span></div></div>
                  ))}
                </>
              ) : <p className="empty">No recent activity.</p>}
            </div>
          </Tilt>

          <Tilt className="half">
            <div className="ph2"><h3>{student ? "Next up" : "Mocks running now"}</h3></div>
            <div className="list">
              {data.runningMocks.length ? data.runningMocks.map((mock) => (
                <div className="li" key={mock.id}><span className="fic">M</span><div className="t"><b>{mock.title}</b><span>{mock.durationMinutes} min</span></div><span className="tag run">Live</span></div>
              )) : <p className="empty">No mocks are running.</p>}
            </div>
          </Tilt>
        </div>
      </main>
    </div>
  );
}
