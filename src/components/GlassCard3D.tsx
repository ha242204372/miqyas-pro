"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";

export function GlassCard3D({
  children,
  className = "",
  tilt = true,
}: {
  children: ReactNode;
  className?: string;
  tilt?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({
    transform: "perspective(1000px) rotateX(0deg) rotateY(0deg)",
  });

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function onMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!tilt || prefersReducedMotion() || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const rotateX = (0.5 - y) * 9;
    const rotateY = (x - 0.5) * 11;
    setStyle({
      transform: `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateZ(6px)`,
      ["--sheen-x" as string]: `${x * 100}%`,
      ["--sheen-y" as string]: `${y * 100}%`,
    });
  }

  function onLeave() {
    setStyle({ transform: "perspective(1000px) rotateX(0deg) rotateY(0deg)" });
  }

  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className={`glass-card glass-card-3d ${className}`}
      style={{
        ...style,
        transformStyle: "preserve-3d",
        transition: "transform 160ms ease",
      }}
    >
      <span className="glass-sheen" />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
