"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { HERO_SAMPLE_LINKS, HERO_SLIDES, HERO_URDU_LINE } from "@/lib/landing-content";
import { POSITIONING } from "@/lib/marketing-pricing";

function PreviewCard({ slideIndex }: { slideIndex: number }) {
  const slide = HERO_SLIDES[slideIndex] ?? HERO_SLIDES[0];
  const [activeRow, setActiveRow] = useState(0);

  useEffect(() => {
    setActiveRow(0);
  }, [slideIndex]);

  return (
    <div className="th-hero-panel w-full min-w-0 max-w-full p-4 sm:p-5">
      <p className="text-sm font-semibold">{slide.previewTitle}</p>
      <p className="mt-1 text-xs text-white/85">{slide.previewSubtitle}</p>
      <div className="mt-4 space-y-2">
        {slide.rows.map((row, index) => {
          const tone = index === 1 ? "th-bid-active" : index === 2 ? "th-bid-coral" : "";
          return (
            <button
              key={row.title}
              type="button"
              className={`th-bid flex min-h-11 w-full items-center justify-between px-3 py-2.5 text-start ${tone} ${
                activeRow === index ? "ring-2 ring-[var(--th-highlight)]" : ""
              }`}
              onClick={() => setActiveRow(index)}
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[var(--th-text)]">{row.title}</span>
                <span className="block text-xs text-[var(--th-text-2)]">{row.detail}</span>
              </span>
              <span
                className={`text-sm font-bold ${
                  index === 1 ? "text-[var(--th-accent-2)]" : index === 2 ? "text-[var(--th-pop-ink)]" : "text-[var(--th-accent)]"
                }`}
              >
                {row.meta}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function HeroSlider({ signedIn }: { signedIn: boolean }) {
  const labelId = useId();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const slide = HERO_SLIDES[index] ?? HERO_SLIDES[0];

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
      className="landing-hero min-w-0 max-w-full overflow-x-hidden"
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
      <div className="mx-auto grid w-full min-w-0 max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.08fr_0.92fr] lg:py-14">
        <div className="min-w-0 max-w-full">
          <div className="flex flex-wrap gap-2">
            <span className="th-aqua-pill px-2.5 py-1 text-xs">Pakistan + GCC</span>
            <span className="th-pop-pill px-2.5 py-1 text-xs">{slide.kicker}</span>
          </div>
          <h1 id={labelId} className="mt-4 max-w-2xl break-words text-3xl font-bold tracking-tight text-[var(--th-text)] sm:text-4xl lg:text-[2.55rem] lg:leading-[1.15]">
            {POSITIONING}
          </h1>
          <p className="font-urdu mt-3 max-w-2xl break-words text-base text-[var(--th-text)]" dir="rtl">
            {HERO_URDU_LINE}
          </p>
          <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--th-text-2)] sm:text-base">{slide.body}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/ready-papers" className="btn-primary inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
              Browse Ready Papers
            </Link>
            <Link href="/practice" className="btn-emerald inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
              Take a Timed Mock
            </Link>
            {signedIn ? (
              <Link href="/dashboard" className="btn-ghost inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
                Dashboard
              </Link>
            ) : (
              <Link href="/signup" className="btn-ghost inline-flex min-h-11 items-center px-4 py-2.5 text-sm">
                Create academy
              </Link>
            )}
          </div>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            {HERO_SAMPLE_LINKS.map((item) => (
              <a key={item.href} href={item.href} className="font-semibold text-[var(--th-accent)] underline-offset-4 hover:underline">
                {item.label}
              </a>
            ))}
          </div>
        </div>
        <PreviewCard slideIndex={index} />
      </div>

      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pb-8 sm:px-6">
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
        <p className="text-xs font-medium text-[var(--th-text-2)]">
          Slide {index + 1} of {HERO_SLIDES.length}
        </p>
      </div>
    </section>
  );
}
