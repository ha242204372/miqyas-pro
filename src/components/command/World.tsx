export function WorldBackdrop() {
  return (
    <>
      {/* Decorative hall layers. pointer-events none so they never steal clicks. */}
      <div className="floor" />
      <div className="horizon" />
      <div className="beam b1" />
      <div className="beam b2" />
    </>
  );
}

function QCard({
  cls,
  style,
  tag,
  q,
  ans,
}: {
  cls: string;
  style: React.CSSProperties;
  tag: string;
  q: string;
  ans: number;
}) {
  return (
    <div className={"qc " + cls} style={style}>
      <div className="qh">
        <span>{tag}</span>
        <span>MCQ</span>
      </div>
      <div className="qs">{q}</div>
      <div className="qo">
        {["A", "B", "C", "D"].map((letter, index) => (
          <span key={letter} className={"qb" + (index === ans ? " on" : "")}>
            {letter}
          </span>
        ))}
      </div>
    </div>
  );
}

export function QuestionConstellation() {
  return (
    <div className="storysky sky" aria-hidden="true">
      <QCard cls="far fl2" style={{ width: 170, insetInlineEnd: 0, bottom: 150 }} tag="Biology" q="Which organelle makes ATP?" ans={2} />
      <QCard
        cls="fl"
        style={{
          width: 210,
          insetInlineEnd: 130,
          bottom: 4,
          transform: "perspective(900px) rotateY(-16deg) rotateX(8deg)",
          ["--base" as string]: "perspective(900px) rotateY(-16deg) rotateX(8deg)",
        }}
        tag="Physics · Ch 3"
        q="The SI unit of force is:"
        ans={1}
      />
      <div className="bub3 fl3" style={{ width: 54, height: 54, background: "var(--aqua)", color: "#062e29", fontSize: 20, insetInlineEnd: 330, bottom: 150 }}>
        B
      </div>
      <div className="bub3 fl" style={{ width: 38, height: 38, background: "var(--coral)", color: "#3a120c", fontSize: 15, insetInlineEnd: 30, bottom: 40 }}>
        ✓
      </div>
    </div>
  );
}

export function PaperBuildPreview() {
  return (
    <div className="build" aria-hidden="true">
      <div className="bh">
        <b>Building: Class 9 Physics mid-term</b>
        <span>Set A · A4</span>
      </div>
      <div className="bline">
        <span className="bn">1</span>Define Newton&apos;s second law.
      </div>
      <div className="bline">
        <span className="bn">2</span>The SI unit of force is:
      </div>
      <div className="bline">
        <span className="bn">3</span>A body of mass 2 kg accelerates at…
      </div>
      <div className="bprog">
        <i />
      </div>
      <div className="bh" style={{ marginTop: 8, marginBottom: 0 }}>
        <span>18 of 25 questions added</span>
        <span>from your bank</span>
      </div>
    </div>
  );
}

export function PaperDeck3D() {
  return (
    <div className="deck" aria-hidden="true">
      <div className="deckin">
        <div className="dp d4" />
        <div className="dp d3" />
        <div className="dp d2" />
        <div className="dp d1">
          <div className="t">
            <span>Class 9 Physics</span>
            <span>Set A</span>
          </div>
          <div className="dl" />
          <div className="dl" style={{ width: "70%" }} />
          <div className="dopts">
            <i />
            <i className="on" />
            <i />
            <i />
          </div>
          <div className="dl" style={{ marginTop: 10 }} />
          <div className="dl" style={{ width: "60%" }} />
        </div>
      </div>
      <div className="dchip c1">OMR ready</div>
      <div className="dchip c2">A4 · EN / UR</div>
    </div>
  );
}
