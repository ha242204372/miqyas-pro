export function DashboardHero3D({
  scoreLabel = "GCC Mock",
  scoreValue = "92%",
}: {
  scoreLabel?: string;
  scoreValue?: string;
}) {
  return (
    <div className="th-hero-panel p-4 sm:p-5" aria-hidden="true">
      <p className="text-sm font-semibold">Dual-medium paper</p>
      <p className="mt-1 text-xs text-white/80">Example: three outputs from one bank</p>
      <div className="mt-4 space-y-2">
        <div className="th-bid flex items-center justify-between px-3 py-2.5">
          <div>
            <p className="text-sm font-semibold">A4 Paper</p>
            <p className="text-xs text-[var(--th-text-2)]">EN / UR · KaTeX</p>
          </div>
          <p className="text-sm font-bold text-[var(--th-accent)]">Print</p>
        </div>
        <div className="th-bid th-bid-active flex items-center justify-between px-3 py-2.5">
          <div>
            <p className="text-sm font-semibold">{scoreLabel}</p>
            <p className="text-xs text-[var(--th-text-2)]">Live auto-grade preview</p>
          </div>
          <p className="text-sm font-bold text-[var(--th-accent-2)]">{scoreValue}</p>
        </div>
        <div className="th-bid th-bid-coral flex items-center justify-between px-3 py-2.5">
          <div>
            <p className="text-sm font-semibold">OMR Sheet</p>
            <p className="text-xs text-[var(--th-text-2)]">Board-ready bubbles</p>
          </div>
          <p className="text-sm font-bold text-[var(--th-pop-ink)]">A4</p>
        </div>
      </div>
    </div>
  );
}
