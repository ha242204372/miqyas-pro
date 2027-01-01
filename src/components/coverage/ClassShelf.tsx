"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type ShelfClass = {
  id: string;
  slug: string;
  name: string;
  curriculumId: string;
  curriculumSlug: string;
  board: string;
  own: boolean;
  coming: boolean;
  selectable: boolean;
  questions: number;
  subjects: { id: string; name: string; questions: number }[];
};

export function ClassShelf({
  selectedId,
  onSelect,
  role,
  curriculumId,
}: {
  selectedId?: string;
  onSelect?: (item: ShelfClass) => void;
  role?: string | null;
  curriculumId?: string;
}) {
  const [classes, setClasses] = useState<ShelfClass[]>([]);
  const staff = role !== "student";

  useEffect(() => {
    fetch("/api/coverage")
      .then((res) => res.json())
      .then((data) => setClasses(data.classes ?? []))
      .catch(() => setClasses([]));
  }, []);

  const visible = classes.filter((item) => {
    if (curriculumId && item.curriculumId !== curriculumId) return false;
    if (item.curriculumSlug === "ptb" && (item.slug === "9" || item.slug === "10")) return true;
    if (item.own) return true;
    return item.questions > 0 && item.curriculumSlug === "ptb";
  });

  const selected = visible.find((item) => item.id === selectedId) ?? visible.find((item) => item.selectable);

  return (
    <div className="gap stack">
      <div>
        <span className="kicker">Coverage</span>
        <h2 className="h2">Choose class and board</h2>
        <p className="sub">Each class shows how many questions it has, so an empty class is never shown as available.</p>
      </div>
      <div className="shelf">
        {visible.map((item) => {
          const on = selected?.id === item.id && item.selectable;
          return (
            <button
              key={item.id}
              type="button"
              className={"cls" + (on ? " on" : "") + (item.coming ? " soon" : "")}
              disabled={!item.selectable}
              onClick={() => item.selectable && onSelect?.(item)}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                <b style={{ color: "var(--navy)", fontSize: 16 }}>{item.name}</b>
                {item.coming ? <span className="chip new">New, coming</span> : null}
                {item.own ? <span className="chip mine">Your academy</span> : null}
                {!item.coming && item.questions === 0 ? <span className="chip">0 questions</span> : null}
                {on ? <span className="chip active">Selected</span> : null}
              </div>
              <span className="sub">{item.own ? `Added by your academy` : item.board}</span>
              <span className="cnt">{item.coming ? "—" : item.questions.toLocaleString("en-US")}</span>
              {item.selectable
                ? item.subjects.slice(0, 4).map((subject) => (
                    <div className="subj" key={subject.id}><span>{subject.name}</span><b>{subject.questions.toLocaleString("en-US")}</b></div>
                  ))
                : null}
              {item.coming ? <p className="sub">The Class 10 bank is not loaded yet. It cannot be chosen for a paper until it has questions.</p> : null}
              {item.own ? <p className="sub">Questions your academy imported. Only your academy can see them.</p> : null}
            </button>
          );
        })}
      </div>
      {selected && selected.questions === 0 && !selected.coming ? (
        <div className="card empty">
          <span className="chip mine">{selected.own ? "Your academy · " : ""}{selected.name}</span>
          <b style={{ fontSize: 18, color: "var(--navy)" }}>No questions in this class yet</b>
          {staff ? (
            <>
              <p className="sub">Import a Word, Excel/CSV or digital PDF file and choose this class as the destination. Approved questions appear here.</p>
              <div className="racts">
                <Link className="btn primary" href="/import">Import questions</Link>
              </div>
            </>
          ) : (
            <p className="sub">Your teacher has not added questions to this class yet.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
