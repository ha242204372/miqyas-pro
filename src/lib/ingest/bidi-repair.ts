const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const SUB = "₀₁₂₃₄₅₆₇₈₉";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mathTokens(text: string): string[] {
  const source = text
    .replace(/∘/g, "°")
    .replace(/[−–]/g, "-")
    .replace(/∠/g, " ∠");
  return (
    source.match(
      new RegExp(
        String.raw`log|ln|sin|cos|tan|ΔH°|ΔH|Δ|[A-Za-z]+(?:[∠][A-Za-z]+)?|[0-9]+(?:\.[0-9]+)?|[+\-=×÷/^√()<>]|[°]|cm|km|mm|\bN\b|\bkJ\b|[${SUPER}${SUB}]+|∠[A-Za-z]?`,
        "gi",
      ),
    ) ?? []
  ).map((token) => token.toLowerCase());
}

function sameMultiset(a: string[], b: string[]) {
  if (a.length !== b.length || a.length < 2) return false;
  const left = [...a].sort();
  const right = [...b].sort();
  return left.every((token, index) => token === right[index]);
}

function englishMathPhrases(english: string): string[] {
  const phrases = new Set<string>();
  const patterns = [
    /(?:log|ln)\s*[A-Za-z0-9.]+(?:\s*=\s*[0-9.]+)?/gi,
    /[A-Za-zΔ∠°∘0-9./+\-−×√()]+\s*=\s*[A-Za-zΔ∠°∘0-9./+\-−×√()]+(?:\s*[A-Za-z°]+)?/g,
    /\d+(?:\.\d+)?\s*(?:cm|km|mm|m|N|kJ)\s*=\s*\d+(?:\.\d+)?\s*(?:cm|km|mm|m|N|kJ)/gi,
    /m∠[A-Z]\s*=\s*\d+(?:\.\d+)?[°∘]?/g,
    /[A-Z][a-z]?[₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹]*\s*[+\-−]\s*[A-Z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹()]+\s*→\s*[A-Z0-9₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹()+\s]+/g,
    /ΔH°?\s*=\s*[+\-−]?\d+(?:\.\d+)?\s*kJ/gi,
  ];
  for (const pattern of patterns) {
    for (const match of english.matchAll(pattern)) {
      const phrase = match[0].replace(/\s+/g, " ").trim();
      if (phrase.length >= 3) phrases.add(phrase);
    }
  }
  return [...phrases].sort((a, b) => b.length - a.length);
}

function urduWindows(urdu: string): { start: number; end: number; text: string }[] {
  const windows: { start: number; end: number; text: string }[] = [];
  const pattern =
    /(?:log|ln|ΔH°?|Δ|[A-Za-z∠°∘0-9.+\-−=×÷/^√()]+(?:\s+[A-Za-z∠°∘0-9.+\-−=×÷/^√()]+){0,8})/gi;
  for (const match of urdu.matchAll(pattern)) {
    const text = match[0].trim();
    if (text.length < 3) continue;
    const start = match.index ?? 0;
    windows.push({ start, end: start + match[0].length, text });
  }
  return windows;
}

function replaceWindow(source: string, start: number, end: number, replacement: string) {
  return `${source.slice(0, start)}${replacement}${source.slice(end)}`.replace(/\s+/g, " ").trim();
}

/** Restore English digit/operator order inside an Urdu line. */
export function repairUrduBidi(urdu: string, english: string): string {
  if (!urdu.trim() || !english.trim()) return urdu;
  let out = urdu.replace(/∘/g, "°");
  const phrases = englishMathPhrases(english);

  for (const phrase of phrases) {
    const want = mathTokens(phrase);
    if (want.length < 2) continue;
    if (out.includes(phrase)) continue;
    const windows = urduWindows(out);
    for (const window of windows) {
      const have = mathTokens(window.text);
      if (!sameMultiset(have, want) && !(have.length >= 2 && sameMultiset(have, want.slice(0, have.length)))) {
        const reversed = [...have].reverse();
        if (!sameMultiset(have, want) && !sameMultiset(reversed, want)) continue;
      }
      if (mathTokens(window.text).join(" ") === want.join(" ")) continue;
      out = replaceWindow(out, window.start, window.end, phrase);
      break;
    }
  }

  // log 345 lost the word log, leaving a bare number and a reversed equality.
  const logGiven = english.match(/log\s+(\d+(?:\.\d+)?)\s*\(\s*given\s+log\s+\1\s*=\s*([0-9.]+)\s*\)/i);
  if (logGiven) {
    const [, value, mantissa] = logGiven;
    const broken = new RegExp(
      String.raw`${escapeRegExp(value)}\s*\(\s*${escapeRegExp(value)}\s*=\s*${escapeRegExp(mantissa)}\s*\)`,
    );
    if (broken.test(out) && !new RegExp(String.raw`log\s+${escapeRegExp(value)}`, "i").test(out)) {
      out = out.replace(broken, `log ${value} (دیا گیا log ${value} = ${mantissa})`);
      out = out.replace(/منٹیسا/g, "مینٹیسا");
    }
  }

  // Scale lines such as "1 m 10 = cm" → "1 cm = 10 m".
  const scale = english.match(/(\d+(?:\.\d+)?)\s*(cm|km|mm|m)\s*=\s*(\d+(?:\.\d+)?)\s*(cm|km|mm|m|N)/i);
  if (scale) {
    const [, left, leftUnit, right, rightUnit] = scale;
    const reversed = new RegExp(
      String.raw`${escapeRegExp(left)}\s*${escapeRegExp(rightUnit)}\s+${escapeRegExp(right)}\s*=\s*${escapeRegExp(leftUnit)}`,
      "i",
    );
    out = out.replace(reversed, `${left} ${leftUnit} = ${right} ${rightUnit}`);
  }

  // ΔH lost its delta: "kJ -566.0 = H" or "+53.08 = H".
  const enthalpy = english.match(/ΔH°?\s*=\s*([+\-−]?\d+(?:\.\d+)?)\s*kJ/i);
  if (enthalpy) {
    const value = enthalpy[1].replace("−", "-");
    out = out.replace(
      new RegExp(String.raw`kJ\s*${escapeRegExp(value)}\s*=\s*H`, "i"),
      `ΔH° = ${value} kJ`,
    );
    out = out.replace(
      new RegExp(String.raw`${escapeRegExp(value)}\s*=\s*H`, "i"),
      `ΔH = ${value} kJ`,
    );
    if (/ΔH/.test(english) && !/ΔH/.test(out) && /\bH\b/.test(out) && /پوزیٹیو|نیگیٹو|positive|negative/i.test(english + out)) {
      out = out.replace(/\bH\b/, "ΔH°");
    }
  }

  return out.replace(/\s+/g, " ").trim();
}

export function repairQuestionUrdu<T extends { stemEn: string; stemUr: string; optionsEn: string[]; optionsUr: string[] }>(
  row: T,
): T {
  const stemUr = repairUrduBidi(row.stemUr, row.stemEn);
  const optionsUr = row.optionsUr.map((option, index) => repairUrduBidi(option, row.optionsEn[index] ?? ""));
  return { ...row, stemUr, optionsUr };
}

export function operatorDigitOrder(text: string): string {
  return (text.replace(/∘/g, "°").replace(/[−–]/g, "-").match(/[0-9]+(?:\.[0-9]+)?|[+\-=×÷/^√<>]|log|ΔH°?|∠/gi) ?? [])
    .map((token) => token.toLowerCase())
    .join(" ");
}

export function bidiOrderDiffers(english: string, urdu: string): boolean {
  if (!english.trim() || !urdu.trim()) return false;
  if (!/[\u0600-\u06FF]/.test(urdu)) return false;
  // Quantity order in a sentence is not a reversed equation.
  if (!/[=<>]|log|∠|→/.test(english) || !/[=<>]|log|∠|→/.test(urdu)) return false;
  const en = operatorDigitOrder(english);
  const ur = operatorDigitOrder(urdu);
  if (!en || !ur) return false;
  if (en === ur) return false;
  const enTokens = en.split(" ");
  const urTokens = ur.split(" ");
  if (enTokens.length < 3 || urTokens.length < 3) return false;
  const reversed = [...urTokens].reverse().join(" ");
  if (reversed === en) return true;
  const enNums = enTokens.filter((token) => /^\d/.test(token)).join(" ");
  const urNums = urTokens.filter((token) => /^\d/.test(token)).join(" ");
  if (enNums && urNums && enNums !== urNums && [...urNums.split(" ")].reverse().join(" ") === enNums) return true;
  return false;
}
