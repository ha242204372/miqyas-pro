"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { HERO_SLIDES, type HeroSlide } from "@/lib/landing-content";

function SlidePreview({ preview }: { preview: HeroSlide["preview"] }) {
  if (preview === "papers") {
    return (
      <div className="landing-preview" aria-hidden="true">
        <div className="landing-sheet">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--th-accent)]">PTB · Class 9 Biology</p>
          <p className="mt-1 text-sm font-bold text-[var(--th-text)]">Chapter 2 · Biodiversity</p>
          <p className="font-urdu mt-2 text-right text-sm text-[var(--th-text)]" dir="rtl">
            حیاتی تنوع کیا ہے؟
          </p>
          <ol className="mt-3 space-y-1.5 text-xs text-[var(--th-text-2)]">
            <li>1. Biodiversity is measured at which levels?</li>
            <li>2. Name the three domains of life.</li>
          </ol>
          <div className="mt-4 grid grid-cols-4 gap-1.5">
            {["A", "B", "C", "D"].map((label) => (
              <span key={label} className="landing-omr">
                {label}
              </span>
            ))}
          </div>
          <p className="mt-3 text-[10px] font-semibold uppercase tracking-wide text-[var(--th-accent-2)]">Set A · OMR attached</p>
        </div>
      </div>
    );
  }

  if (preview === "bundle") {
    return (
      <div className="landing-preview" aria-hidden="true">
        <div className="landing-sheet">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--th-accent-2)]">Ready library</p>
          <p className="mt-1 text-sm font-bold text-[var(--th-text)]">PTB 9th Biology</p>
          <ul className="mt-3 space-y-2 text-xs text-[var(--th-text-2)]">
            <li className="rounded-lg bg-[var(--th-highlight-soft)] px-2 py-1.5">Chapter tests · no login</li>
            <li className="rounded-lg bg-[var(--th-surface-2)] px-2 py-1.5">Quarter · Half · Full book</li>
            <li className="rounded-lg bg-[var(--th-pop-soft)] px-2 py-1.5">Board-pattern paper</li>
          </ul>
          <div className="mt-4 rounded-xl border border-[var(--th-border)] bg-[var(--th-surface)] px-3 py-2 text-xs font-semibold text-[var(--th-text)]">
            Sets A–D + Keys + OMR · .zip
            <span className="mt-1 block font-medium text-[var(--th-text-2)]">Editable Word .docx included</span>
          </div>
        </div>
      </div>
    );
  }

  if (preview === "mock") {
    return (
      <div className="landing-preview" aria-hidden="true">
        <div className="landing-sheet">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[var(--th-text)]">Timed CBT mock</p>
            <span className="th-aqua-pill px-2 py-0.5 text-[10px]">12:40 left</span>
          </div>
          <p className="mt-3 text-xs text-[var(--th-text-2)]">Q4. The basic unit of classification is:</p>
          <div className="mt-2 grid gap-1.5 text-xs">
            <span className="rounded-lg border border-[var(--th-highlight)] bg-[var(--th-highlight-soft)] px-2 py-1.5">A. Species</span>
            <span className="rounded-lg border border-[var(--th-border)] px-2 py-1.5">B. Genus</span>
            <span className="rounded-lg border border-[var(--th-border)] px-2 py-1.5">C. Family</span>
          </div>
          <p className="mt-4 text-xs font-semibold text-[var(--th-accent)]">Auto-grade · WhatsApp share ready</p>
        </div>
      </div>
    );
  }

  return (
    <div className="landing-preview" aria-hidden="true">
      <div className="landing-sheet">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--th-accent)]">Academic suite</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <span className="rounded-xl bg-[var(--th-highlight-soft)] px-2 py-3 font-semibold text-[var(--th-text)]">Syllabus Planner</span>
          <span className="rounded-xl bg-[var(--th-surface-2)] px-2 py-3 font-semibold text-[var(--th-text)]">Date Sheet</span>
          <span className="rounded-xl bg-[var(--th-pop-soft)] px-2 py-3 font-semibold text-[var(--th-text)]">Revision Planner</span>
          <span className="rounded-xl border border-[var(--th-border)] px-2 py-3 font-semibold text-[var(--th-text)]">Urdu Certificates</span>
        </div>
        <p className="mt-4 text-xs text-[var(--th-text-2)]">Bulk PDF ingest stays human-reviewed. No auto-publish.</p>
      </div>
    </div>
  );
}

export function HeroSlider({ signedIn }: { signedIn: boolean }) {
  const labelId = useId();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const slide = HERO_SLIDES[index] ?? HERO_SLIDES[0];
  const dashboardHref = signedIn ? "/dashboard" : "/login?next=/dashboard";
  const dashboardLabel = signedIn ? "Open Dashboard" : "Open Dashboard / Sign in";

  useEffect(() => {
    if (paused) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused, index]);

  function go(next: number) {
    setIndex((next + HERO_SLIDES.length) % HERO_SLIDES.length);
  }

  return (
    <section
      className="landing-hero"
      tabIndex={0}
      aria-roledescription="carousel"
      aria-labelledby={labelId}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          go(index + 1);
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          go(index - 1);
        }
      }}
    >
      <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:py-16">
        <div className="min-w-0">
          <p id={labelId} className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-highlight)]">
            {slide.kicker}
          </p>
          <h1 className="mt-3 max-w-xl text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.7rem] lg:leading-[1.15]">
            {slide.title}
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/82 sm:text-base">{slide.body}</p>
          <ul className="mt-5 flex flex-wrap gap-2">
            {slide.points.map((point) => (
              <li key={point} className="rounded-full border border-white/18 bg-white/8 px-3 py-1 text-xs font-semibold text-white">
                {point}
              </li>
            ))}
          </ul>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={dashboardHref} className="btn-primary px-4 py-2.5 text-sm">
              {dashboardLabel}
            </Link>
            <Link href="/ready-papers" className="btn-ghost landing-hero-secondary px-4 py-2.5 text-sm">
              {signedIn ? "Browse Ready Papers" : "Explore Ready Papers"}
            </Link>
          </div>
        </div>
        <SlidePreview preview={slide.preview} />
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pb-8 sm:px-6">
        <div className="flex items-center gap-2">
          <button type="button" className="landing-slider-btn" onClick={() => go(index - 1)} aria-label="Previous slide">
            <ChevronLeft size={18} />
          </button>
          <button type="button" className="landing-slider-btn" onClick={() => go(index + 1)} aria-label="Next slide">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Hero slides">
          {HERO_SLIDES.map((item, slideIndex) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={slideIndex === index}
              aria-label={`Show slide ${slideIndex + 1}: ${item.kicker}`}
              className={`landing-dot ${slideIndex === index ? "landing-dot-active" : ""}`}
              onClick={() => setIndex(slideIndex)}
            >
              {slideIndex + 1}
            </button>
          ))}
        </div>
        <p className="text-xs font-medium text-white/70">
          Slide {index + 1} of {HERO_SLIDES.length}
        </p>
      </div>
    </section>
  );
}
