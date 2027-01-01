"use client";

import katex from "katex";
import { Fragment, type ReactNode } from "react";

function renderKatex(tex: string) {
  return katex.renderToString(tex, {
    throwOnError: false,
    displayMode: false,
    strict: "ignore",
  });
}

function wrapLatin(chunk: string, dir: "ltr" | "rtl", keyPrefix: string): ReactNode[] {
  if (dir === "ltr") return [<Fragment key={keyPrefix}>{chunk}</Fragment>];
  const nodes: ReactNode[] = [];
  const re = /[A-Za-z0-9][A-Za-z0-9._+\-/=^%°µΩω]*|[0-9]+/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(chunk))) {
    if (match.index > last) {
      nodes.push(<Fragment key={`${keyPrefix}-t${i}`}>{chunk.slice(last, match.index)}</Fragment>);
    }
    nodes.push(
      <bdi key={`${keyPrefix}-l${i}`} dir="ltr" className="bdi-isolate">
        {match[0]}
      </bdi>,
    );
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < chunk.length) {
    nodes.push(<Fragment key={`${keyPrefix}-end`}>{chunk.slice(last)}</Fragment>);
  }
  return nodes;
}

export function BidiMath({
  text,
  dir = "ltr",
  className = "",
}: {
  text?: string | null;
  dir?: "ltr" | "rtl";
  className?: string;
}) {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const re = /\$([^$]+)\$/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) {
      parts.push(...wrapLatin(text.slice(last, match.index), dir, `p${i}`));
    }
    parts.push(
      <bdi
        key={`k${i}`}
        dir="ltr"
        className="bdi-isolate mx-0.5 inline-block align-middle"
        dangerouslySetInnerHTML={{ __html: renderKatex(match[1]) }}
      />,
    );
    last = match.index + match[0].length;
    i += 1;
  }
  if (last < text.length) {
    parts.push(...wrapLatin(text.slice(last), dir, `tail`));
  }
  return (
    <span dir={dir} className={`bdi-isolate ${className}`} style={{ unicodeBidi: "isolate" }}>
      {parts}
    </span>
  );
}

export function optionLabels(lang: "en" | "ur" | "ar") {
  if (lang === "ur") return ["الف", "ب", "ج", "د"];
  if (lang === "ar") return ["أ", "ب", "ج", "د"];
  return ["A", "B", "C", "D"];
}

export function dirFor(lang: "en" | "ur" | "ar"): "ltr" | "rtl" {
  return lang === "en" ? "ltr" : "rtl";
}

export function fontFor(lang: "en" | "ur" | "ar") {
  if (lang === "ur") return "font-urdu";
  if (lang === "ar") return "font-arabic";
  return "";
}
