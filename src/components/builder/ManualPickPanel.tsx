"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ReportQuestionButton } from "@/components/reports/ReportQuestion";
import { MCQ_MAX } from "@/lib/builder-limits";
import { canContinueManual, filterManualQuestions, manualSelectionNotice, sumMarks } from "@/lib/manual-selection";
import type { QuestionDTO } from "@/lib/types";

export type TrayItem = QuestionDTO & { marks: number };

export function ManualPickPanel({
  questions,
  chapters,
  selected,
  onChange,
  sectionLabel,
  onSectionLabel,
  attemptN,
  onAttemptN,
  onContinue,
  canImport,
}: {
  questions: QuestionDTO[];
  chapters: { id: string; nameEn: string }[];
  selected: TrayItem[];
  onChange: (items: TrayItem[]) => void;
  sectionLabel: string;
  onSectionLabel: (value: string) => void;
  attemptN: number;
  onAttemptN: (value: number) => void;
  onContinue: () => void;
  canImport: boolean;
}) {
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("all");
  const [chapterId, setChapterId] = useState("all");
  const allowedChapterIds = chapters.map((chapter) => chapter.id);
  const list = useMemo(
    () =>
      filterManualQuestions(
        questions.map((question) => ({ ...question, sourceLabel: question.sourceLabel ?? "Additional" })),
        { search, chapterId, source, allowedChapterIds },
      ),
    [questions, search, chapterId, source, allowedChapterIds],
  );
  const ids = new Set(selected.map((item) => item.id));
  const full = selected.length >= MCQ_MAX;
  const notice = manualSelectionNotice(selected.length);
  const total = sumMarks(selected);
  const fewInChapter = chapterId !== "all" && list.length > 0 && list.length < 8;

  useEffect(() => {
    document.body.classList.add("manual-pick-open");
    return () => document.body.classList.remove("manual-pick-open");
  }, []);

  function toggle(question: QuestionDTO) {
    if (ids.has(question.id)) {
      onChange(selected.filter((item) => item.id !== question.id));
      return;
    }
    if (full) return;
    onChange([...selected, { ...question, marks: question.marks || 1 }]);
  }

  function move(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= selected.length) return;
    const copy = selected.slice();
    const current = copy[index];
    copy[index] = copy[next];
    copy[next] = current;
    onChange(copy);
  }

  return (
    <div className="gap builder">
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="filters">
          <input className="inp" aria-label="Search questions" placeholder="Search questions" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select className="inp" style={{ width: "auto" }} aria-label="Source" value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="all">All sources</option>
            <option>Your academy</option>
            <option>Exercise</option>
            <option>Past paper</option>
            <option>Additional</option>
          </select>
        </div>
        <div className="chapters" role="group" aria-label="Chapter filter">
          <button type="button" aria-pressed={chapterId === "all"} onClick={() => setChapterId("all")}>All chapters</button>
          {chapters.map((chapter) => (
            <button type="button" key={chapter.id} aria-pressed={chapterId === chapter.id} onClick={() => setChapterId(chapter.id)}>
              {chapter.nameEn}
            </button>
          ))}
        </div>
        <div className="sub">{list.length} questions · {selected.length} selected</div>
        {fewInChapter && canImport ? (
          <div className="notice info">
            <div>
              <b>This chapter has few questions</b>
              <p>Import questions for this chapter into your academy bank, then pick them here.</p>
              <Link className="btn small primary" href="/import" style={{ marginTop: 8 }}>Import questions for this chapter</Link>
            </div>
          </div>
        ) : null}
        {list.length === 0 ? (
          <div className="empty">
            <b>No questions match these filters</b>
            <p className="sub">Miqyas will not quietly use questions from other chapters. Try another chapter or clear the search.</p>
            <div className="racts">
              <button type="button" className="btn small" onClick={() => { setChapterId("all"); setSearch(""); setSource("all"); }}>Show all chapters</button>
              {canImport ? <Link className="btn small primary" href="/import">Import questions for this chapter</Link> : null}
            </div>
          </div>
        ) : (
          list.map((question) => {
            const on = ids.has(question.id);
            const blocked = full && !on;
            return (
              <div key={question.id} className={"row" + (on ? " on" : "") + (blocked ? " locked" : "")}>
                <button
                  type="button"
                  className={"pick" + (on ? " on" : "")}
                  aria-pressed={on}
                  aria-label={(on ? "Remove: " : "Add: ") + question.stemEn}
                  disabled={blocked}
                  onClick={() => toggle(question)}
                >
                  {on ? "✓" : ""}
                </button>
                <div>
                  <div className="qmeta">
                    <span>{question.chapterName}</span>
                    <span>·</span>
                    <span className={"chip" + (question.sourceLabel === "Your academy" ? " mine" : "")}>{question.sourceLabel ?? "Additional"}</span>
                    <span>·</span>
                    <span>MCQ</span>
                  </div>
                  <div>{question.stemEn}</div>
                </div>
                <ReportQuestionButton questionId={question.id} stem={question.stemEn} meta={question.chapterName} sourceScreen="builder" />
              </div>
            );
          })
        )}
      </div>
      <div className="tray">
        <div className="trayhead">
          <div>
            <b>Selected · {selected.length} MCQs</b>
            <div style={{ fontSize: 12, opacity: 0.85 }}>Paper rule: 20 to 100 MCQs</div>
          </div>
          <div className="tot"><span style={{ fontSize: 12 }}>Total marks</span><strong>{total}</strong></div>
        </div>
        <div className="traybody">
          <div className={"meter" + (selected.length < 20 ? " low" : "")} aria-hidden="true">
            <i style={{ width: `${Math.min(100, selected.length)}%` }} />
          </div>
          {selected.length > 0 ? (
            <div className={"notice " + notice.tone}><div><b>{notice.title}</b><p>{notice.body}</p></div></div>
          ) : null}
          {selected.length === 0 ? (
            <div className="empty"><b>No questions picked yet</b><p className="sub">Tick questions in the list to add them here. Pick at least 20 MCQs.</p></div>
          ) : (
            <>
              <div className="secband">
                <input aria-label="Section label" value={sectionLabel} onChange={(event) => onSectionLabel(event.target.value)} />
                <span className="chip">{selected.length} × marks</span>
                <span className="chip active">Section marks {total}</span>
              </div>
              <label className="sub" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                Attempt any
                <input className="inp" style={{ width: 64, minHeight: 34 }} type="number" min={1} max={selected.length} value={Math.min(attemptN, Math.max(1, selected.length))} onChange={(event) => onAttemptN(Math.min(selected.length, Math.max(1, Number(event.target.value) || 1)))} />
                of {selected.length}
              </label>
              <div className="traylist">
                {selected.map((question, index) => (
                  <div className="titem" key={question.id}>
                    <span className="num">{index + 1}</span>
                    <span className="txt" title={question.stemEn}>{question.stemEn}</span>
                    <input
                      aria-label={`Marks for question ${index + 1}`}
                      type="number"
                      min={0}
                      value={question.marks}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        onChange(selected.map((item) => (item.id === question.id ? { ...item, marks: Number.isFinite(value) ? value : 0 } : item)));
                      }}
                    />
                    <span style={{ display: "flex", gap: 4 }}>
                      <button type="button" className="iconbtn" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                      <button type="button" className="iconbtn" aria-label="Move down" disabled={index === selected.length - 1} onClick={() => move(index, 1)}>↓</button>
                      <button type="button" className="iconbtn" aria-label="Remove question" onClick={() => onChange(selected.filter((item) => item.id !== question.id))}>×</button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="trayfoot">
            <button type="button" className="btn primary" disabled={!canContinueManual(selected.length)} onClick={onContinue}>
              Continue to paper
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
