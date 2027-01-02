"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "@/app/gap-screens.css";

export default function SignupPage() {
  const router = useRouter();
  const [academyName, setAcademyName] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [city, setCity] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ academyName, adminFullName, email, password, confirmPassword, city, phone }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not create this academy. Check the details and try again.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <main className="gap mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
      <div className="stack">
        <span className="kicker">Academy trial</span>
        <h1 className="h1">Create your academy</h1>
        <p className="sub">Start a trial workspace. You will land on the dashboard with the setup guide at step 1.</p>
        <form className="card stack" onSubmit={onSubmit} noValidate>
          {error ? (
            <div className="notice warn" role="alert" id="signup-error">
              <div>
                <b>{error}</b>
              </div>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="academy-name">Academy name</label>
            <input id="academy-name" className="inp" autoComplete="organization" value={academyName} onChange={(event) => setAcademyName(event.target.value)} required aria-invalid={Boolean(error)} aria-describedby={error ? "signup-error" : undefined} />
          </div>
          <div className="field">
            <label htmlFor="admin-name">Admin full name</label>
            <input id="admin-name" className="inp" autoComplete="name" value={adminFullName} onChange={(event) => setAdminFullName(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="signup-email">Email</label>
            <input id="signup-email" className="inp" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="signup-password">Password</label>
            <input id="signup-password" className="inp" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="signup-confirm">Confirm password</label>
            <input id="signup-confirm" className="inp" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="signup-city">City <span className="sub">(optional)</span></label>
            <input id="signup-city" className="inp" autoComplete="address-level2" value={city} onChange={(event) => setCity(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="signup-phone">Phone <span className="sub">(optional)</span></label>
            <input id="signup-phone" className="inp" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </div>
          <button type="submit" className="btn primary block" disabled={busy}>{busy ? "Creating academy…" : "Start trial"}</button>
          <p className="sub">Already have an account? <Link href="/login">Sign in</Link></p>
        </form>
      </div>
    </main>
  );
}
