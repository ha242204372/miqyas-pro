"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  GUIDE_CHANGE_EVENT,
  guideResumeVisible,
  publishGuideChange,
  type GuideSnapshot,
} from "@/lib/guide-events";

function scrollToGuide() {
  document.getElementById("setup-guide")?.scrollIntoView({ block: "start" });
}

export function GuideResumeChip() {
  const [data, setData] = useState<GuideSnapshot | null>(null);
  useEffect(() => {
    function apply(next: GuideSnapshot | null) {
      setData(next);
    }
    fetch("/api/guide", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(apply)
      .catch(() => apply(null));
    function onChange(event: Event) {
      apply((event as CustomEvent<GuideSnapshot>).detail ?? null);
    }
    window.addEventListener(GUIDE_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(GUIDE_CHANGE_EVENT, onChange);
  }, []);
  if (!guideResumeVisible(data) || !data) return null;
  const label = `${Math.min(data.progress.currentStep, data.total)}/${data.total}`;
  async function resumeGuide() {
    const res = await fetch("/api/guide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "resume" }),
    });
    if (!res.ok) return;
    const next = (await res.json()) as GuideSnapshot;
    publishGuideChange(next);
    setData(next);
    if (window.location.pathname !== "/dashboard") {
      window.location.assign("/dashboard#setup-guide");
      return;
    }
    requestAnimationFrame(scrollToGuide);
  }
  return (
    <button type="button" className="resumechip" onClick={() => void resumeGuide()}>
      <span className="resumechip-full">Continue setup {label}</span>
      <span className="resumechip-short">Setup {label}</span>
    </button>
  );
}

export function SetupGuide() {
  const [data, setData] = useState<GuideSnapshot | null>(null);

  function apply(next: GuideSnapshot) {
    setData(next);
    publishGuideChange(next);
  }

  async function load() {
    const res = await fetch("/api/guide", { cache: "no-store" });
    if (res.ok) apply(await res.json());
  }

  useEffect(() => {
    load();
    function onChange(event: Event) {
      const next = (event as CustomEvent<GuideSnapshot>).detail;
      if (next) setData(next);
    }
    window.addEventListener(GUIDE_CHANGE_EVENT, onChange);
    return () => window.removeEventListener(GUIDE_CHANGE_EVENT, onChange);
    // Load once on mount; later updates come from act() and the shared guide event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function act(action: string, step?: number) {
    const res = await fetch("/api/guide", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, step }),
    });
    if (res.ok) apply(await res.json());
  }

  if (!data) return null;
  const doneCount = data.progress.completedSteps.length;
  if (doneCount >= data.total) return null;
  const step = data.steps.find((item) => item.id === data.progress.currentStep) ?? data.steps[0];

  if (data.progress.hidden) {
    return (
      <div className="notice info" id="setup-guide" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <b>Setup guide hidden · {doneCount} of {data.total} steps done</b>
          <p>Pick up where you left off. Hiding the guide keeps your progress.</p>
        </div>
        <button type="button" className="btn small primary" onClick={() => act("resume")}>
          Continue setup {Math.min(data.progress.currentStep, data.total)}/{data.total}
        </button>
      </div>
    );
  }

  return (
    <div className="guide" id="setup-guide">
      <div className="gsteps">
        <b>Getting started</b>
        {data.steps.map((item) => {
          const done = data.progress.completedSteps.includes(item.id);
          const now = item.id === data.progress.currentStep;
          return (
            <button
              key={item.id}
              type="button"
              className={"gstep" + (now ? " now" : "") + (done ? " done" : "")}
              onClick={() => act("goto", item.id)}
              style={{ textAlign: "start" }}
            >
              <i>{done ? "✓" : item.id}</i>
              <span>{item.title}</span>
            </button>
          );
        })}
      </div>
      <div className="gbody">
        <span className="kicker">Step {step.id} of {data.total}</span>
        <h2 className="h1" style={{ fontSize: 24 }}>{step.title}</h2>
        <p className="sub">{step.body}</p>
        <div className="racts">
          <Link className="btn primary" href={step.href}>{step.cta}</Link>
          <button type="button" className="btn" onClick={() => act("complete", step.id)}>Next step</button>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn ghost" onClick={() => act("hide")}>Hide guide</button>
        </div>
        <p className="sub" style={{ fontSize: 12 }}>Hiding the guide keeps your progress. “Continue setup” stays in the top bar until every step is done.</p>
      </div>
    </div>
  );
}
