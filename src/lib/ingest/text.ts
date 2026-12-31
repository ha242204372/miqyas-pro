import { createHash } from "node:crypto";
import { evaluateQuestion, summarize } from "@/lib/ingest/parse";
import { isProfileId, profileForSubject } from "@/lib/ingest/profiles";
import type { IngestDetect, IngestParseResult, IngestProfileId } from "@/lib/ingest/types";
import type { BankDuplicateRow, IngestSourceContext } from "@/lib/ingest-source-tag";
import { parseMcqText } from "@/lib/pdf-mcq";

function textDetect(profile: IngestProfileId): IngestDetect {
  return {
    pageCount: 1,
    headerText: "",
    profile,
    chapterNumber: null,
    classLabel: null,
    board: null,
    fingerprint: {
      urduChars: 0,
      latinChars: 0,
      bilingual: false,
      urduOnly: false,
      englishOnly: true,
      adnanHeader: false,
    },
  };
}

export function parseIngestText(input: {
  text: string;
  fileName?: string;
  profile?: string | null;
  subjectSlug?: string | null;
  existing?: BankDuplicateRow[];
  chapterId?: string;
  source?: IngestSourceContext | null;
}): IngestParseResult {
  const profile: IngestProfileId =
    (isProfileId(input.profile) ? input.profile : null) ?? profileForSubject(input.subjectSlug) ?? "maths";
  const parsed = parseMcqText(input.text);
  const questions = parsed.map((row, index) => {
    const number = Number(row.localId.match(/^pdf-(\d+)/)?.[1] ?? index + 1);
    return evaluateQuestion(
      {
        number,
        stemEn: row.stemEn,
        stemUr: row.stemUr,
        optionsEn: [...row.optionsEn],
        optionsUr: [...row.optionsUr],
        answer: row.correctOptionIndex === null ? "" : ("ABCD"[row.correctOptionIndex] ?? ""),
        page: 1,
        valid: row.reviewReasons.length === 0,
        reasons: row.reviewReasons,
      },
      index,
      input.existing ?? [],
      input.chapterId ?? "",
      input.source ?? null,
    );
  });
  return {
    saved: false,
    cached: false,
    fileHash: createHash("sha256").update(input.text).digest("hex"),
    fileName: input.fileName || "pasted-text",
    profile,
    engine: "text",
    pageCount: 1,
    headerText: "",
    detect: textDetect(profile),
    summary: summarize(questions),
    questions,
  };
}
