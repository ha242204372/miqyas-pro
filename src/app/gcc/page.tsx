"use client";

import Link from "next/link";
import { useState } from "react";
import { KSA_PLANS, PRICING_NOTE, UAE_PLANS } from "@/lib/marketing-pricing";

const COPY = {
  en: {
    brand: "Miqyas Pro GCC",
    kicker: "Saudi Arabia and the UAE",
    title: "Qudurat, Tahsili, Cambridge, and IB papers for Gulf schools",
    body: "Prepare Saudi Qudurat and Tahsili practice, plus Cambridge IGCSE, A-Level, and IB papers, in English and Arabic. Pricing is shown separately for Saudi Arabia and the UAE.",
    enter: "Enter the app",
    console: "Console",
    pakistan: "Pakistan",
    sample: "Download IGCSE sample PDF",
    pricing: "GCC pricing",
    ksa: "Saudi Arabia",
    uae: "United Arab Emirates",
    tracks: ["Saudi Qudurat", "Saudi Tahsili", "Cambridge IGCSE", "Cambridge A-Level", "IB"],
    note: PRICING_NOTE,
    month: "per month, proposed",
    teacher: "Teacher",
    school: "School",
    ksaTeacher: "One teacher for Qudurat, Tahsili, or Cambridge classes",
    ksaSchool: "One Saudi school",
    uaeTeacher: "One teacher for Cambridge or IB classes",
    uaeSchool: "One UAE school",
  },
  ar: {
    brand: "مقياس برو الخليج",
    kicker: "المملكة العربية السعودية والإمارات",
    title: "أوراق القدرات والتحصيلي وكامبريدج والبكالوريا الدولية لمدارس الخليج",
    body: "أعد تدريب القدرات والتحصيلي، إضافة إلى أوراق كامبريدج IGCSE والمستوى A والبكالوريا الدولية، بالعربية والإنجليزية. تظهر الأسعار بشكل منفصل للسعودية والإمارات.",
    enter: "ادخل إلى التطبيق",
    console: "لوحة التحكم",
    pakistan: "باكستان",
    sample: "حمّل نموذج IGCSE بصيغة PDF",
    pricing: "أسعار الخليج",
    ksa: "المملكة العربية السعودية",
    uae: "الإمارات العربية المتحدة",
    tracks: ["القدرات", "التحصيلي", "كامبريدج IGCSE", "كامبريدج المستوى A", "البكالوريا الدولية"],
    note: "أسعار مقترحة للتخطيط. المستودع لا يحدد أسعاراً تجارية، لذلك هذه الأرقام ليست أسعاراً مفوترة حالياً.",
    month: "شهرياً، مقترح",
    teacher: "معلم",
    school: "مدرسة",
    ksaTeacher: "معلم واحد للقدرات أو التحصيلي أو صفوف كامبريدج",
    ksaSchool: "مدرسة سعودية واحدة",
    uaeTeacher: "معلم واحد لصفوف كامبريدج أو البكالوريا الدولية",
    uaeSchool: "مدرسة إماراتية واحدة",
  },
};

export default function GccLandingPage() {
  const [lang, setLang] = useState<"en" | "ar">("en");
  const t = COPY[lang];
  const rtl = lang === "ar";

  return (
    <div className="app-canvas min-h-screen" dir={rtl ? "rtl" : "ltr"} lang={lang}>
      <header className="border-b border-white/10 px-4 py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Link href="/gcc" className="font-bold text-white">{t.brand}</Link>
          <nav className="flex flex-wrap gap-2 text-sm">
            <button type="button" className="btn-ghost px-3 py-1.5" onClick={() => setLang(rtl ? "en" : "ar")}>
              {rtl ? "English" : "العربية"}
            </button>
            <Link href="/pakistan" className="btn-ghost px-3 py-1.5">{t.pakistan}</Link>
            <Link href="/" className="btn-ghost px-3 py-1.5">{t.console}</Link>
            <Link href="/login" className="btn-primary px-3 py-1.5">{t.enter}</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        <section className="glass-panel p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-200">{t.kicker}</p>
          <h1 className="mt-2 text-3xl font-bold text-white">{t.title}</h1>
          <p className="mt-3 max-w-3xl text-sm text-slate-300">{t.body}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {t.tracks.map((track) => (
              <span key={track} className="rounded-full border border-white/15 px-3 py-1 text-xs text-slate-100">{track}</span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/login" className="btn-primary px-4 py-2 text-sm">{t.enter}</Link>
            <a href="/api/public/samples/paper?region=gcc&set=A" className="btn-ghost px-4 py-2 text-sm">{t.sample}</a>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-bold text-white">{t.pricing}</h2>
          <p className="mt-2 text-sm text-amber-200">{rtl ? t.note : PRICING_NOTE}</p>
          <h3 className="mt-4 text-lg font-semibold text-white">{t.ksa}</h3>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {KSA_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-emerald-200">{plan.name === "Teacher" ? t.teacher : t.school}</p>
                <p className="mt-2 text-2xl font-bold text-white">{plan.price}</p>
                <p className="text-sm text-slate-300">{t.month}</p>
                <p className="mt-2 text-sm text-slate-200">{plan.name === "Teacher" ? t.ksaTeacher : t.ksaSchool}</p>
              </article>
            ))}
          </div>
          <h3 className="mt-6 text-lg font-semibold text-white">{t.uae}</h3>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            {UAE_PLANS.map((plan) => (
              <article key={plan.name} className="glass-panel p-5">
                <p className="text-xs uppercase text-emerald-200">{plan.name === "Teacher" ? t.teacher : t.school}</p>
                <p className="mt-2 text-2xl font-bold text-white">{plan.price}</p>
                <p className="text-sm text-slate-300">{t.month}</p>
                <p className="mt-2 text-sm text-slate-200">{plan.name === "Teacher" ? t.uaeTeacher : t.uaeSchool}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
