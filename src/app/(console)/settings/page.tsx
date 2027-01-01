"use client";

import { useEffect, useState } from "react";

type Branding = {
  nameEn: string;
  nameUr: string;
  nameAr: string;
  tagline: string | null;
  address: string | null;
  contactWhatsapp: string | null;
  logoData: string | null;
  watermarkText: string | null;
  watermarkOpacity: number;
  headerStyle: string;
};

export default function SettingsPage() {
  const [branding, setBranding] = useState<Branding | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch("/api/branding")
      .then((r) => r.json())
      .then((d) => setBranding(d.branding));
  }, []);

  async function save() {
    if (!branding) return;
    if (!branding.nameEn.trim()) {
      setMessage("Institute name (EN) is required.");
      return;
    }
    const opacity = Number(branding.watermarkOpacity);
    if (!Number.isFinite(opacity) || opacity < 0 || opacity > 0.3) {
      setMessage("Watermark opacity must be between 0 and 0.3.");
      return;
    }
    const res = await fetch("/api/branding", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(branding),
    });
    const data = await res.json();
    if (!res.ok) return setMessage(data.error ?? "Unable to save branding");
    setBranding(data.branding);
    setMessage("White-label branding saved.");
  }

  function onLogo(file: File | null) {
    if (!file || !branding) return;
    const reader = new FileReader();
    reader.onload = () => setBranding({ ...branding, logoData: String(reader.result) });
    reader.readAsDataURL(file);
  }

  if (!branding) return <p className="text-[var(--th-text-2)]">Loading branding…</p>;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">White-label</p>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Institute / publisher branding</h1>
      </div>
      <div className="glass-panel grid min-w-0 gap-3 overflow-hidden p-5 md:grid-cols-2">
        <label className="text-sm text-[var(--th-text-2)]">
          Institute name (EN)
          <input className="mt-1 w-full rounded-xl px-3 py-2" value={branding.nameEn} onChange={(e) => setBranding({ ...branding, nameEn: e.target.value })} />
        </label>
        <label className="text-sm text-[var(--th-text-2)]">
          Institute name (UR)
          <input className="mt-1 w-full rounded-xl px-3 py-2 font-urdu" dir="rtl" value={branding.nameUr} onChange={(e) => setBranding({ ...branding, nameUr: e.target.value })} />
        </label>
        <label className="text-sm text-[var(--th-text-2)]">
          Institute name (AR)
          <input className="mt-1 w-full rounded-xl px-3 py-2 font-arabic" dir="rtl" value={branding.nameAr} onChange={(e) => setBranding({ ...branding, nameAr: e.target.value })} />
        </label>
        <input className="rounded-xl px-3 py-2" value={branding.tagline ?? ""} onChange={(e) => setBranding({ ...branding, tagline: e.target.value })} placeholder="Tagline" />
        <input className="rounded-xl px-3 py-2" value={branding.address ?? ""} onChange={(e) => setBranding({ ...branding, address: e.target.value })} placeholder="Address" />
        <input className="rounded-xl px-3 py-2" value={branding.contactWhatsapp ?? ""} onChange={(e) => setBranding({ ...branding, contactWhatsapp: e.target.value })} placeholder="WhatsApp" />
        <input className="rounded-xl px-3 py-2" value={branding.watermarkText ?? ""} onChange={(e) => setBranding({ ...branding, watermarkText: e.target.value })} placeholder="Watermark text" />
        <label className="text-sm text-[var(--th-text-2)]">
          Watermark opacity
          <input type="number" min={0} max={0.3} step={0.01} className="mt-1 w-full rounded-xl px-3 py-2" value={branding.watermarkOpacity} onChange={(e) => setBranding({ ...branding, watermarkOpacity: Number(e.target.value) })} />
        </label>
        <select className="rounded-xl px-3 py-2" value={branding.headerStyle} onChange={(e) => setBranding({ ...branding, headerStyle: e.target.value })}>
          <option value="classic">Classic header</option>
          <option value="compact">Compact header</option>
          <option value="banner">Banner header</option>
        </select>
        <input type="file" accept="image/*" className="w-full min-w-0 rounded-xl px-3 py-2 text-sm" onChange={(e) => onLogo(e.target.files?.[0] ?? null)} />
        {branding.logoData ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={branding.logoData} alt="Logo preview" className="h-16 object-contain" />
        ) : null}
        <button type="button" className="btn-primary px-4 py-2 text-sm" onClick={save}>
          Save branding
        </button>
      </div>
      {message ? <p className="text-sm text-[var(--th-accent-2)]">{message}</p> : null}
    </div>
  );
}
