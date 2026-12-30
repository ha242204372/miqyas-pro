"use client";

import { useEffect, useRef, useState } from "react";

export function ScaledPreview({
  children,
  landscape = false,
}: {
  children: React.ReactNode;
  landscape?: boolean;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [box, setBox] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const measure = () => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;
      const naturalWidth = inner.offsetWidth;
      const naturalHeight = inner.offsetHeight;
      const nextScale = naturalWidth === 0 ? 1 : Math.min(1, outer.clientWidth / naturalWidth);
      setScale(nextScale);
      setBox({ width: naturalWidth * nextScale, height: naturalHeight * nextScale });
    };

    measure();
    const observer = new ResizeObserver(measure);
    if (outerRef.current) observer.observe(outerRef.current);
    if (innerRef.current) observer.observe(innerRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div ref={outerRef} className="w-full min-w-0 max-w-full">
      <div
        className="mx-auto overflow-hidden"
        style={{
          width: box.width || "100%",
          height: box.height || "auto",
        }}
      >
        <div
          ref={innerRef}
          style={{
            width: landscape ? "297mm" : "210mm",
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
