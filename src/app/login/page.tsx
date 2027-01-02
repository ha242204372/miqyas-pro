"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PaperBuildPreview, QuestionConstellation, WorldBackdrop } from "@/components/command/World";
import { postLoginPath } from "@/lib/post-login";
import "@/app/command-centre.css";

type LoginState = "default" | "error" | "loading" | "locked";

function Icon({ name }: { name: "mail" | "lock" | "eye" | "eyeoff" | "arrow" }) {
  const paths = {
    mail: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="3" />
        <path d="m4 7 8 6 8-6" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="11" width="14" height="10" rx="2.5" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeoff: (
      <>
        <path d="M3 3l18 18" />
        <path d="M10.6 5.7A10.6 10.6 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3.2 3.9M6.3 6.6A17 17 0 0 0 2 12s3.6 6.5 10 6.5a10 10 0 0 0 4.2-.9" />
      </>
    ),
    arrow: (
      <>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
      </>
    ),
  };
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [state, setState] = useState<LoginState>("default");
  const [message, setMessage] = useState("");
  const [info, setInfo] = useState("");
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [lang, setLang] = useState<"en" | "ar" | "ur">("en");

  useEffect(() => {
    const stored = window.localStorage.getItem("miqyas-lang");
    if (stored === "ar" || stored === "ur" || stored === "en") setLang(stored);
    function onLanguage(event: Event) {
      const detail = (event as CustomEvent<string>).detail;
      if (detail === "en" || detail === "ar" || detail === "ur") setLang(detail);
    }
    window.addEventListener("miqyas-lang", onLanguage);
    return () => window.removeEventListener("miqyas-lang", onLanguage);
  }, []);

  useEffect(() => {
    if (state !== "locked" || !retryAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [state, retryAt]);

  const locked = state === "locked" && retryAt !== null && retryAt > now;
  const loading = state === "loading";
  const disabled = locked || loading;
  const rtl = lang === "ur" || lang === "ar";
  const remain = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;
  const countdown = `${String(Math.floor(remain / 60)).padStart(2, "0")}:${String(remain % 60).padStart(2, "0")}`;

  function chooseLang(next: "en" | "ar" | "ur") {
    setLang(next);
    window.localStorage.setItem("miqyas-lang", next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === "en" ? "ltr" : "rtl";
    window.dispatchEvent(new CustomEvent("miqyas-lang", { detail: next }));
  }

  async function finish(res: Response) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 429) {
      const until = data.lockedUntil ? Date.parse(data.lockedUntil) : NaN;
      const seconds = Number.isFinite(until) ? Math.max(1, Math.ceil((until - Date.now()) / 1000)) : Number(data.retryAfter ?? res.headers.get("retry-after") ?? 0);
      setRetryAt(Date.now() + Math.max(1, seconds) * 1000);
      setState("locked");
      setMessage(data.error || "Sign-in is paused.");
      return;
    }
    if (!res.ok) {
      setState("error");
      setMessage(data.error || "Email or password is incorrect.");
      return;
    }
    router.push(postLoginPath(params.get("next")));
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setState("loading");
    setMessage("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    await finish(res);
  }

  async function demo(role: "admin" | "sub_admin" | "teacher" | "student") {
    setState("loading");
    setMessage("");
    const res = await fetch("/api/auth/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    await finish(res);
  }

  return (
    <div className="mq world lg" dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <WorldBackdrop />
      <header className="lgtop">
        <Link className="brand latin" href="/" dir="ltr">
          <span className="brandmark">م</span>
          <span>
            Miqyas <span style={{ color: "#7fe6d6" }}>Pro</span>
          </span>
        </Link>
        <div className="topr">
          <div className="langpill" role="group" aria-label="Language">
            {(["en", "ar", "ur"] as const).map((item) => (
              <button key={item} type="button" className={lang === item ? "on" : ""} aria-pressed={lang === item} onClick={() => chooseLang(item)}>
                {item.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="lggrid">
        <section className="story">
          <QuestionConstellation />
          <span className="kicker latin" dir="ltr">
            <i />
            Miqyas Pro · Exam command centre
          </span>
          <h2 className="big latin" dir="ltr">
            Your questions,
            <br />
            <em>not ours.</em>
          </h2>
          <p className="lead latin" dir="ltr">Bring your academy&apos;s own papers. Check every question, then print the paper or run a timed online mock.</p>
          <PaperBuildPreview />
        </section>

        <form className={"lgp enter latin" + (state === "error" ? " shake" : "")} dir="ltr" onSubmit={onSubmit}>
          <div className="pk">Institute console</div>
          <h1>Welcome back</h1>
          <p className="gsub">Sign in to your academy workspace.</p>
          {state === "error" ? (
            <div className="alert err" role="alert">
              <span aria-hidden="true">!</span>
              <div>
                <b>{message}</b>
                Check both and try again.
              </div>
            </div>
          ) : null}
          {info ? (
            <div className="alert info" role="status">
              <span aria-hidden="true">i</span>
              <div>{info}</div>
            </div>
          ) : null}
          {locked ? (
            <div className="alert lock" role="alert">
              <span aria-hidden="true">⏱</span>
              <div>
                <b>Too many attempts.</b>
                {message} Ask your academy admin to reset your password.
              </div>
            </div>
          ) : null}
          <div className="fld">
            <label htmlFor="mq-email">Email</label>
            <div className={"inp" + (state === "error" ? " bad" : "")}>
              <input id="mq-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} disabled={disabled} aria-invalid={state === "error"} required />
              <span className="ico">
                <Icon name="mail" />
              </span>
            </div>
          </div>
          <div className="fld">
            <label htmlFor="mq-pw">Password</label>
            <div className={"inp pw" + (state === "error" ? " bad" : "")}>
              <input id="mq-pw" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={disabled} aria-invalid={state === "error"} required />
              <button type="button" className="eye" aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} onClick={() => setShow(!show)}>
                <Icon name={show ? "eyeoff" : "eye"} />
              </button>
              <span className="ico">
                <Icon name="lock" />
              </span>
            </div>
          </div>
          <div className="row">
            <button type="button" className="chk" role="checkbox" aria-checked={remember} onClick={() => setRemember(!remember)}>
              <span className={"box" + (remember ? " on" : "")} aria-hidden="true">
                {remember ? "✓" : ""}
              </span>
              Remember me
            </button>
            <button type="button" className="link" onClick={() => setInfo("Ask your academy admin to reset your password.")}>
              Forgot password?
            </button>
          </div>
          <button type="submit" className={"cta" + (loading ? " busy" : locked ? " lockb" : "")} disabled={disabled} aria-busy={loading}>
            {loading ? (
              <>
                <span className="spin" aria-hidden="true" />
                Signing in…
              </>
            ) : locked ? (
              `Try again in ${countdown}`
            ) : (
              <>
                <span>Sign in</span>
                <span className="disc">
                  <Icon name="arrow" />
                </span>
              </>
            )}
          </button>
          <div className="div">Or try a demo account</div>
          <div className="roles">
            <button type="button" className="role" disabled={loading} onClick={() => demo("admin")}>
              <span className="ri">AD</span>Admin
            </button>
            <button type="button" className="role" disabled={loading} onClick={() => demo("sub_admin")}>
              <span className="ri">SA</span>Sub-admin
            </button>
            <button type="button" className="role" disabled={loading} onClick={() => demo("teacher")}>
              <span className="ri">T</span>Teacher
            </button>
            <button type="button" className="role" disabled={loading} onClick={() => demo("student")}>
              <span className="ri">S</span>Student
            </button>
          </div>
          <p className="fine">Demo accounts use the seeded academy data.</p>
          <p className="fine">New academy? <Link href="/signup">Create a trial workspace</Link></p>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
