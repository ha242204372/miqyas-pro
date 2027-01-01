"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { WorldBackdrop } from "@/components/command/World";
import { AccountStatusPill } from "@/components/account/AccountStatusPill";
import { GuideResumeChip } from "@/components/guide/SetupGuide";
import { canImportQuestions } from "@/lib/import-roles";

export function CommandCentreChrome({
  children,
  role,
  userName,
  current,
}: {
  children: React.ReactNode;
  role: string;
  userName: string;
  current: string;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [lang, setLang] = useState<"en" | "ar" | "ur">("en");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const rtl = lang !== "en";
  const student = role === "student";
  const nav = student
    ? [["Dashboard", "/dashboard"], ["Mock Exams", "/mock"], ["Free Practice", "/practice"], ["Results", "/dashboard#student-results"]]
    : [
        ["Dashboard", "/dashboard"],
        ["Paper Builder", "/builder"],
        ["Question Bank", "/bank"],
        ["Mock Exams", "/mock"],
        ...(canImportQuestions(role) ? [["Import", "/import"] as const] : []),
      ];

  useEffect(() => {
    const stored = window.localStorage.getItem("miqyas-lang");
    if (stored === "ar" || stored === "ur" || stored === "en") setLang(stored);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? "rtl" : "ltr";
  }, [lang, rtl]);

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
    const previous = html.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      html.style.overflow = previous;
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function chooseLang(next: "en" | "ar" | "ur") {
    setLang(next);
    window.localStorage.setItem("miqyas-lang", next);
  }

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
              <Link key={label} href={href} aria-current={href === current ? "page" : undefined}>
                {label}
              </Link>
            ))}
          </nav>
          <button
            ref={menuButtonRef}
            type="button"
            className="menubtn"
            aria-expanded={menuOpen}
            aria-controls="import-menu"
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
          <span className="avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span>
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
        <nav ref={menuRef} id="import-menu" className="menupanel latin" dir="ltr" aria-label="Main">
          {nav.map(([label, href]) => (
            <Link key={label} href={href} aria-current={href === current ? "page" : undefined} onClick={() => setMenuOpen(false)}>
              {label}
            </Link>
          ))}
          <button type="button" className="ghost" onClick={logout}>Sign out</button>
        </nav>
      ) : null}
      {children}
    </div>
  );
}
