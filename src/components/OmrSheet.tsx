export function OmrSheet({
  title,
  count,
}: {
  title: string;
  count: number;
}) {
  const bubbles = ["A", "B", "C", "D"];
  return (
    <section className="print-break mt-8 rounded-xl border border-slate-300 p-5">
      <h2 className="text-center text-lg font-bold">OMR Answer Sheet</h2>
      <p className="mb-4 text-center text-sm text-slate-600">{title}</p>
      <div className="mb-4 grid grid-cols-2 gap-3 text-sm">
        <div className="border-b border-slate-400 pb-1">Student name: ______________________</div>
        <div className="border-b border-slate-400 pb-1">Roll no: ______________</div>
      </div>
      <div className="grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-3">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="w-6 font-semibold">{i + 1}.</span>
            {bubbles.map((b) => (
              <span
                key={b}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-slate-700 text-[10px]"
              >
                {b}
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
