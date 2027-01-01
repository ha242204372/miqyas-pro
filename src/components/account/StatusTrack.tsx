export function StatusTrack({ at }: { at: 0 | 1 | 2 }) {
  const names = ["Trial", "Payment pending", "Active"];
  const subs = ["Days left shown", "Payment sent, being checked", "Switches on as soon as payment is confirmed"];
  return (
    <div className="track" aria-label="Account status steps">
      {names.map((name, index) => (
        <div key={name} className={"step" + (index < at ? " done" : index === at ? " now" : "")}>
          <i>{index < at ? "✓" : index + 1}</i>
          <b>{name}</b>
          <small>{subs[index]}</small>
        </div>
      ))}
    </div>
  );
}
