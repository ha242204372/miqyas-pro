"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { GlassCard3D } from "@/components/GlassCard3D";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { postLoginPath } from "@/lib/post-login";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("admin@miqyas.local");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Login failed");
      return;
    }
    router.push(postLoginPath(params.get("next")));
  }

  async function demo() {
    setLoading(true);
    const res = await fetch("/api/auth/demo", { method: "POST" });
    setLoading(false);
    if (!res.ok) {
      setError("Demo sign-in failed.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="login-canvas flex min-h-screen flex-col">
      <header className="app-header px-4 py-3">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <BrandMark href="/" />
          <LanguageSwitch compact />
        </div>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <GlassCard3D className="w-full max-w-md p-8">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--th-accent)]">Miqyas Pro</p>
            <span className="th-aqua-pill px-2.5 py-0.5 text-xs">PK + GCC</span>
            <span className="th-pop-pill px-2.5 py-0.5 text-xs">Institute console</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[var(--th-text)]">Sign in to the institute console</h1>
          <p className="mt-2 text-sm text-[var(--th-text-2)]">
            Pakistan boards and GCC exam tracks, dual-medium papers, and timed mock exams.
          </p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-medium text-[var(--th-text)]">
              Email
              <input
                className="mt-1 w-full rounded-xl px-3 py-2"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                required
              />
            </label>
            <label className="block text-sm font-medium text-[var(--th-text)]">
              Password
              <input
                className="mt-1 w-full rounded-xl px-3 py-2"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                required
              />
            </label>
            {error ? <p className="text-sm text-[var(--th-danger)]">{error}</p> : null}
            <button disabled={loading} className="btn-primary w-full py-2.5">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
          <button type="button" onClick={demo} className="btn-emerald mt-3 w-full py-2.5 text-sm">
            1-click demo admin sign-in
          </button>
        </GlassCard3D>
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
