"use client";

export function OsmPage({
  page,
  total,
  subject,
  klass,
  footer,
  showCenterHeader,
  children,
}: {
  page: number;
  total: number;
  subject: string;
  klass: string;
  footer: string;
  showCenterHeader?: boolean;
  children: React.ReactNode;
}) {
  const nn = String(page).padStart(2, "0");
  const of = String(total).padStart(2, "0");
  return (
    <section className="osm-page a4-sheet relative mx-auto bg-white text-black">
      <span className="osm-cross osm-cross-tl" aria-hidden>
        +
      </span>
      <span className="osm-cross osm-cross-tr" aria-hidden>
        +
      </span>
      <span className="osm-cross osm-cross-bl" aria-hidden>
        +
      </span>
      <span className="osm-cross osm-cross-br" aria-hidden>
        +
      </span>

      <header className="osm-header">
        <div className="osm-pagebox-wrap">
          <div className="osm-pagebox">{nn}</div>
          <div className="osm-pageof">of {of}</div>
        </div>
        <div className="osm-header-center">
          {showCenterHeader ? (
            <>
              <div className="font-bold">
                {subject}, {klass}
              </div>
              <div className="text-[10px]">Write each answer only in its own space, inside the margins.</div>
            </>
          ) : null}
        </div>
        <div className="osm-roll-wrap">
          <div className="osm-rollbox" />
          <div className="osm-pageof">Roll No.</div>
        </div>
      </header>

      <div className="osm-body">{children}</div>
      <footer className="osm-footer">{footer}</footer>
    </section>
  );
}

export function Bubble({ label }: { label: string }) {
  return <span className="osm-bubble">{label}</span>;
}

export function DigitBoxes({ count }: { count: number }) {
  return (
    <div className="flex justify-center gap-1">
      {Array.from({ length: count }).map((_, i) => (
        <span key={i} className="osm-digit" />
      ))}
    </div>
  );
}

export function OmGrid({ cols }: { cols: number }) {
  return (
    <div className="osm-omr-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {Array.from({ length: cols }).map((_, col) => (
        <div key={col} className="flex flex-col items-center gap-[2px]">
          {Array.from({ length: 10 }).map((__, n) => (
            <Bubble key={n} label={String(n)} />
          ))}
        </div>
      ))}
    </div>
  );
}
