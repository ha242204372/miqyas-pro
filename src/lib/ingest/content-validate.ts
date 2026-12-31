const LETTERS = ["A", "B", "C", "D"] as const;
const INVISIBLE = /[\u0000\u200B\uFEFF]/g;

export type ContentRow = {
  stemEn?: string | null;
  stemUr?: string | null;
  optionsEn?: string[] | null;
  optionsUr?: string[] | null;
  correctOptionIndex?: number | null;
};

export function normalizeContentText(value: string | null | undefined) {
  return String(value ?? "")
    .replace(INVISIBLE, "")
    .replace(/\s+/g, " ")
    .trim();
}

function four(values: string[] | null | undefined) {
  return [0, 1, 2, 3].map((index) => normalizeContentText(values?.[index] ?? ""));
}

function filled(options: string[]) {
  return options.filter(Boolean);
}

function uniqueCount(options: string[], urdu: boolean) {
  const keys = filled(options).map((item) => {
    if (urdu || /[=+\-−×÷/^√∠Δ°]|[0-9]/.test(item)) return item;
    return item.toLowerCase();
  });
  return new Set(keys).size;
}

export function normalizeContentRow(row: ContentRow) {
  return {
    stemEn: normalizeContentText(row.stemEn),
    stemUr: normalizeContentText(row.stemUr),
    optionsEn: four(row.optionsEn ?? []),
    optionsUr: four(row.optionsUr ?? []),
    correctOptionIndex: row.correctOptionIndex ?? null,
  };
}

export function contentGateReasons(row: ContentRow): string[] {
  const next = normalizeContentRow(row);
  const reasons: string[] = [];
  const enFilled = filled(next.optionsEn);
  const urFilled = filled(next.optionsUr);
  const englishOptionsReady = enFilled.length === 4 && uniqueCount(next.optionsEn, false) === 4;
  const urduOptionsReady = urFilled.length === 4 && uniqueCount(next.optionsUr, true) === 4;
  const englishComplete = Boolean(next.stemEn) && englishOptionsReady;
  const urduComplete = Boolean(next.stemUr) && urduOptionsReady;
  const englishPresent = Boolean(next.stemEn) || enFilled.length > 0;
  const urduPresent = Boolean(next.stemUr) || urFilled.length > 0;

  if (!next.stemEn && !next.stemUr && !englishOptionsReady && !urduOptionsReady) reasons.push("stem empty");

  if (!englishComplete && !urduComplete) {
    if (englishPresent) {
      if (enFilled.length !== 4) {
        const missing = LETTERS.filter((_, index) => !next.optionsEn[index]);
        reasons.push(missing.length === 1 ? `English option ${missing[0]} empty` : "English options incomplete");
      } else if (uniqueCount(next.optionsEn, false) !== 4) {
        reasons.push("options identical");
      }
    }
    if (urduPresent) {
      if (urFilled.length !== 4) {
        const missing = LETTERS.filter((_, index) => !next.optionsUr[index]);
        reasons.push(missing.length === 1 ? `Urdu option ${missing[0]} empty` : "Urdu options incomplete");
      } else if (uniqueCount(next.optionsUr, true) !== 4) {
        reasons.push("Urdu options identical");
      }
    }
    if (!englishPresent && !urduPresent) reasons.push("options incomplete");
  } else {
    if (englishPresent && !englishComplete) {
      if (enFilled.length !== 4) {
        const missing = LETTERS.filter((_, index) => !next.optionsEn[index]);
        reasons.push(missing.length === 1 ? `English option ${missing[0]} empty` : "English options incomplete");
      }       else if (uniqueCount(next.optionsEn, false) !== 4) reasons.push("options identical");
    }
    if (urduPresent && !urduComplete) {
      if (urFilled.length !== 4) {
        const missing = LETTERS.filter((_, index) => !next.optionsUr[index]);
        reasons.push(missing.length === 1 ? `Urdu option ${missing[0]} empty` : "Urdu options incomplete");
      }       else if (uniqueCount(next.optionsUr, true) !== 4) reasons.push("Urdu options identical");
    }
  }

  if (next.correctOptionIndex !== 0 && next.correctOptionIndex !== 1 && next.correctOptionIndex !== 2 && next.correctOptionIndex !== 3) {
    reasons.push("Answer key missing");
  }
  return [...new Set(reasons)];
}

export function contentRowIsValid(row: ContentRow) {
  return contentGateReasons(row).length === 0;
}
