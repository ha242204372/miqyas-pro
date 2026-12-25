export function DashboardHero3D({
  scoreLabel = "GCC Mock",
  scoreValue = "92%",
}: {
  scoreLabel?: string;
  scoreValue?: string;
}) {
  return (
    <div className="hero-scene" aria-hidden="true">
      <div className="hero-stack hero-float">
        <div className="hero-layer hero-layer-back" />
        <div className="hero-layer hero-layer-mid" />
        <div className="hero-layer hero-layer-front">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-indigo-200">
            Miqyas Pro
          </p>
          <p className="mt-2 text-sm font-semibold text-white">Dual-medium exam paper</p>
          <p className="mt-1 text-xs text-slate-200">PTB Physics · EN / UR · KaTeX</p>
          <div className="mt-4 rounded-xl border border-white/15 bg-slate-950/35 px-3 py-2">
            <p className="text-[11px] text-emerald-200">{scoreLabel}</p>
            <p className="text-2xl font-black text-white">{scoreValue}</p>
            <p className="text-[11px] text-slate-300">Live auto-grade preview</p>
          </div>
        </div>
      </div>
    </div>
  );
}
