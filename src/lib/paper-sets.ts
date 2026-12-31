import type { QuestionDTO } from "./types";

export type PaperSetLabel = "A" | "B" | "C" | "D";

function hashSeed(input: string) {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let t = seed || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], seed: number) {
  const next = [...items];
  const rand = rng(seed);
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function buildPaperSet<T extends QuestionDTO>(
  questions: T[],
  setLabel: PaperSetLabel,
  paperKey: string,
) {
  if (setLabel === "A") return questions.map((q) => ({ ...q }));
  const seed = hashSeed(`${paperKey}:${setLabel}`);
  return shuffle(questions, seed).map((q, index) => {
    const optionSource = q.optionsEn?.some((option) => option.trim()) ? q.optionsEn : q.optionsUr;
    if (q.questionType !== "mcq" || !optionSource?.length) return { ...q };
    const order = shuffle(
      optionSource.map((_, i) => i),
      seed + index + 17,
    );
    const remap = (opts: string[] | null) => (opts ? order.map((i) => opts[i] ?? "") : opts);
    const correct =
      q.correctOptionIndex === null || q.correctOptionIndex === undefined
        ? q.correctOptionIndex
        : order.indexOf(q.correctOptionIndex);
    return {
      ...q,
      optionsEn: remap(q.optionsEn),
      optionsUr: remap(q.optionsUr),
      optionsAr: remap(q.optionsAr),
      correctOptionIndex: correct,
      answerKeyEn:
        correct !== null && correct !== undefined && q.optionsEn?.some((option) => option.trim())
          ? remap(q.optionsEn)?.[correct] ?? q.answerKeyEn
          : q.answerKeyEn,
    };
  });
}

export const SET_LABELS: PaperSetLabel[] = ["A", "B", "C", "D"];
