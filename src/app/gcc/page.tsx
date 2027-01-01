"use client";

import Link from "next/link";
import { useState } from "react";
import { KSA_PLANS, POSITIONING, PRICING_NOTE, UAE_PLANS } from "@/lib/marketing-pricing";

const COPY = {
  en: {
    brand: "Miqyas Pro GCC",
    kicker: "For teachers, schools, and institutions",
    title: POSITIONING,
    body: "Miqyas Pro is for teachers and schools in Saudi Arabia and the UAE. Prepare Qudurat, Tahsili, Cambridge, and IB work from one bank, then print papers or run timed mocks. Prices are shown in SAR and AED.",
    enter: "Enter the app",
    pakistan: "Pakistan",
    demo: "Public demo",
    sample: "Download IGCSE sample PDF",
    pricing: "GCC pricing",
    ksa: "Saudi Arabia",
    uae: "United Arab Emirates",
    tracks: ["Saudi Qudurat", "Saudi Tahsili", "Cambridge IGCSE", "Cambridge A-Level", "IB"],
    note: PRICING_NOTE,
  },
  ar: {
    brand: "مقياس برو الخليج",
    kicker: "للمعلمين والمدارس والمؤسسات",
    title: "بنك واحد ومخرجان: أوراق جاهزة للطباعة واختبارات موقوتة فورية",
    body: "مقياس برو مخصص للمعلمين والمدارس في السعودية والإمارات. أعد أوراق القدرات والتحصيلي وكامبريدج والبكالوريا الدولية من بنك واحد، ثم اطبع الأوراق أو شغّل اختبارات موقوتة. الأسعار بالريال والدرهم.",
    enter: "ادخل إلى التطبيق",
    pakistan: "باكستان",
    demo: "عرض عام",
    sample: "حمّل نموذج IGCSE بصيغة PDF",
    pricing: "أسعار الخليج",
    ksa: "المملكة العربية السعودية",
    uae: "الإمارات العربية المتحدة",
    tracks: ["القدرات", "التحصيلي", "كامبريدج IGCSE", "كامبريدج المستوى A", "البكالوريا الدولية"],
    note: "أسعار تخطيطية للمعلمين والمدارس والطلاب. تواصل مع مؤسستك لمعرفة الأسعار الحالية.",
    plans: {
      "Student Mock Pass": { name: "اشتراك اختبارات الطالب", audience: "طالب واحد يتدرب باختبارات موقوتة" },
      "School / Center": { name: "مدرسة / مركز", audience: "مدرسة أو مركز مع مقاعد للمعلمين" },
    },
    prices: {
      "SAR 49/month": "٤٩ ر.س / شهر",
      "SAR 129/3 months": "١٢٩ ر.س / ٣ أشهر",
      "SAR 249/year": "٢٤٩ ر.س / سنة",
      "SAR 1,800/year (10 teacher seats)": "١٬٨٠٠ ر.س / سنة (١٠ مقاعد معلمين)",
      "AED 35/month": "٣٥ د.إ / شهر",
      "AED 299/year": "٢٩٩ د.إ / سنة",
      "AED 1,800/year (10 seats)": "١٬٨٠٠ د.إ / سنة (١٠ مقاعد)",
      "AED 3,500/year (25 seats)": "٣٬٥٠٠ د.إ / سنة (٢٥ مقعداً)",
    },
  },
};

export default function GccLandingPage() {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const t = COPY[lang];
  const rtl = lang === "ar";

  return (
    <div className="app-canvas min-h-screen" dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <header className="app-header sticky top-0 z-30 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href="/gcc" className="font-bold text-[var(--th-text)]">{t.brand}</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setLang(rtl ? "en" : "ar")}>
              {rtl ? "English" : "العربية"}
            </button>
            <Link href="/demo" className="btn-ghost px-3 py-1.5">{t.demo}</Link>
            <Link href="/pakistan" className="btn-ghost px-3 py-1.5">{t.pakistan}</Link>
            <Link href="/login" className="btn-primary px-3 py-1.5">{t.enter}</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <section className="glass-panel p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent-2)]">{t.kicker}</p>
          <h1 className="mt-2 text-3xl font-bold text-[var(--th-text)]">{t.title}</h1>
          <p className="mt-3 max-w-3xl text-sm text-[var(--th-text-2)]">{t.body}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {t.tracks.map((track) => (
              <span key={track} className="rounded-full border border-[var(--th-border)] px-3 py-1 text-xs text-[var(--th-text)]">{track}</span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/login" className="btn-primary px-4 py-2 text-sm">{t.enter}</Link>
            <a href="/api/public/samples/paper?region=gcc&set=A" className="btn-ghost px-4 py-2 text-sm">{t.sample}</a>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-[var(--th-text)]">{t.pricing}</h2>
          <p className="mt-2 text-sm text-[var(--th-warn)]">{rtl ? t.note : PRICING_NOTE}</p>
          <h3 className="mt-4 text-lg font-semibold text-[var(--th-text)]">{t.ksa}</h3>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {KSA_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-[var(--th-accent-2)]">{rtl ? COPY.ar.plans[plan.name as keyof typeof COPY.ar.plans].name : plan.name}</p>
                <ul className="mt-2 space-y-1">
                  {plan.prices.map((price) => (
                    <li key={price} className="text-xl font-bold text-[var(--th-text)]">{rtl ? COPY.ar.prices[price as keyof typeof COPY.ar.prices] : price}</li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-[var(--th-text-2)]">{rtl ? COPY.ar.plans[plan.name as keyof typeof COPY.ar.plans].audience : plan.audience}</p>
              </article>
            ))}
          </div>
          <h3 className="mt-6 text-lg font-semibold text-[var(--th-text)]">{t.uae}</h3>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {UAE_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-[var(--th-accent-2)]">{rtl ? COPY.ar.plans[plan.name as keyof typeof COPY.ar.plans].name : plan.name}</p>
                <ul className="mt-2 space-y-1">
                  {plan.prices.map((price) => (
                    <li key={price} className="text-xl font-bold text-[var(--th-text)]">{rtl ? COPY.ar.prices[price as keyof typeof COPY.ar.prices] : price}</li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-[var(--th-text-2)]">{rtl ? COPY.ar.plans[plan.name as keyof typeof COPY.ar.plans].audience : plan.audience}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
