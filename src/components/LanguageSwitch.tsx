"use client";

import { useEffect, useState } from "react";

const LANGS = [
  { id: "en", label: "EN", dir: "ltr" },
  { id: "ar", label: "AR", dir: "rtl" },
  { id: "ur", label: "UR", dir: "rtl" },
] as const;

type Lang = (typeof LANGS)[number]["id"];

const STORAGE_KEY = "miqyas-lang";

function applyLanguage(lang: Lang) {
  const selected = LANGS.find((item) => item.id === lang) ?? LANGS[0];
  document.documentElement.lang = selected.id;
  document.documentElement.dir = selected.dir;
}

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const next = stored === "ar" || stored === "ur" || stored === "en" ? stored : "en";
    setLang(next);
    applyLanguage(next);
    function onLanguage(event: Event) {
      const detail = (event as CustomEvent<Lang>).detail;
      if (detail === "en" || detail === "ar" || detail === "ur") setLang(detail);
    }
    window.addEventListener("miqyas-lang", onLanguage);
    return () => window.removeEventListener("miqyas-lang", onLanguage);
  }, []);

  function choose(next: Lang) {
    setLang(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    applyLanguage(next);
    window.dispatchEvent(new CustomEvent("miqyas-lang", { detail: next }));
  }

  return (
    <div className={`flex gap-1 rounded-full border border-[color-mix(in_srgb,var(--th-highlight)_48%,var(--th-border))] bg-[var(--th-highlight-soft)] p-0.5 ${compact ? "text-[10px]" : "text-[10px]"} font-semibold tracking-wide`} role="group" aria-label="Language">
      {LANGS.map((item) => {
        const active = lang === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => choose(item.id)}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full px-2 py-0.5 ${
              active ? "bg-[var(--th-accent)] text-white" : "text-[var(--th-text-2)]"
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
