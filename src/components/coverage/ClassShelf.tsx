"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ClassDialog, type ClassFormValue } from "@/components/coverage/ClassDialog";

export type ShelfClass = {
  id: string;
  slug: string;
  name: string;
  curriculumId: string;
  curriculumSlug: string;
  board: string;
  own: boolean;
  academyClassId?: string | null;
  level?: string | null;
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
  const [dialog, setDialog] = useState<"add" | "rename" | null>(null);
  const [editing, setEditing] = useState<ShelfClass | null>(null);
  const [notice, setNotice] = useState("");
  const addRef = useRef<HTMLButtonElement>(null);
  const staff = role !== "student";
  const canManage = role === "admin" || role === "sub_admin";

  function load() {
    fetch("/api/coverage")
      .then((res) => res.json())
      .then((data) => setClasses(data.classes ?? []))
      .catch(() => setClasses([]));
  }

  useEffect(() => {
    load();
  }, []);

  const visible = classes.filter((item) => {
    if (curriculumId && item.curriculumId !== curriculumId) return false;
    if (item.curriculumSlug === "ptb" && (item.slug === "9" || item.slug === "10")) return true;
    if (item.own) return true;
    return item.questions > 0 && item.curriculumSlug === "ptb";
  });

  const selected = visible.find((item) => item.id === selectedId) ?? visible.find((item) => item.selectable);

  async function saveClass(value: ClassFormValue) {
    const payload = {
      label: value.label,
      level: value.level,
      customLevel: value.customLevel,
      board: value.board || "Punjab",
    };
    const res = await fetch(dialog === "rename" && editing?.academyClassId ? `/api/classes/${editing.academyClassId}` : "/api/classes", {
      method: dialog === "rename" ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error ?? "Could not save the class.";
    setDialog(null);
    setEditing(null);
    setNotice(dialog === "rename" ? "Class renamed." : "Class added.");
    load();
    return null;
  }

  async function archiveClass(item: ShelfClass) {
    if (!item.academyClassId) return;
    const res = await fetch(`/api/classes/${item.academyClassId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "archive" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(data.error ?? "Could not archive the class.");
      return;
    }
    setNotice(data.deleted ? "Empty class removed." : "Class archived. Questions stay in your academy bank.");
    load();
  }

  return (
    <div className="gap stack">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
        <div>
          <span className="kicker">Coverage</span>
          <h2 className="h2">Choose class and board</h2>
          <p className="sub">Each class shows how many questions it has, so an empty class is never shown as available.</p>
        </div>
        {canManage ? (
          <button ref={addRef} type="button" className="btn primary" onClick={() => { setEditing(null); setDialog("add"); }}>
            Add class
          </button>
        ) : null}
      </div>
      {notice ? <p className="sub" role="status">{notice}</p> : null}
      <div className="shelf">
        {visible.map((item) => {
          const on = selected?.id === item.id && item.selectable;
          return (
            <div key={item.id} className={"cls" + (on ? " on" : "") + (item.coming ? " soon" : "")}>
              <button
                type="button"
                disabled={!item.selectable}
                onClick={() => item.selectable && onSelect?.(item)}
                style={{ display: "flex", flexDirection: "column", gap: 8, textAlign: "start", border: 0, background: "transparent", padding: 0 }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                  <b style={{ color: "var(--navy)", fontSize: 16 }}>{item.name}</b>
                  {item.coming ? <span className="chip new">New, coming</span> : null}
                  {item.own ? <span className="chip mine">Your academy</span> : null}
                  {!item.coming && item.questions === 0 ? <span className="chip">0 questions</span> : null}
                  {on ? <span className="chip active">Selected</span> : null}
                </div>
                <span className="sub">{item.own ? `${item.board}${item.level ? ` · Level ${item.level}` : ""}` : item.board}</span>
                <span className="cnt">{item.coming ? "—" : item.questions.toLocaleString("en-US")}</span>
                {item.selectable
                  ? item.subjects.slice(0, 4).map((subject) => (
                      <div className="subj" key={subject.id}><span>{subject.name}</span><b>{subject.questions.toLocaleString("en-US")}</b></div>
                    ))
                  : null}
                {item.coming ? <p className="sub">The Class 10 bank is not loaded yet. It cannot be chosen for a paper until it has questions.</p> : null}
                {item.own ? <p className="sub">Questions your academy imported. Only your academy can see them.</p> : null}
              </button>
              {canManage && item.own && item.academyClassId ? (
                <div className="racts">
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => {
                      setEditing(item);
                      setDialog("rename");
                    }}
                  >
                    Rename
                  </button>
                  <button type="button" className="btn small" onClick={() => void archiveClass(item)}>
                    Archive
                  </button>
                </div>
              ) : null}
            </div>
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
      {dialog ? (
        <ClassDialog
          title={dialog === "rename" ? "Rename class" : "Add class"}
          submitLabel={dialog === "rename" ? "Save class" : "Add class"}
          trigger={addRef.current}
          initial={
            editing
              ? {
                  label: editing.name,
                  level: editing.level && ["9", "10", "11", "12"].includes(editing.level) ? editing.level : "custom",
                  customLevel: editing.level && !["9", "10", "11", "12"].includes(editing.level) ? editing.level : "",
                  board: editing.board || "Punjab",
                }
              : { board: "Punjab", level: "9" }
          }
          onClose={() => {
            setDialog(null);
            setEditing(null);
          }}
          onSubmit={saveClass}
        />
      ) : null}
    </div>
  );
}
