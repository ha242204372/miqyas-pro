import type { IngestProfileId } from "@/lib/ingest/types";
import { matchDuplicate, type DuplicateMatch } from "@/lib/pdf-mcq";

/** Seed tag prefixes from src/db/seed-*-adnan*.ts. */
export const SUBJECT_SEED_TAG_PREFIX: Record<string, string> = {
  biology: "adnan-bio9",
  mathematics: "adnan-maths9",
  maths: "adnan-maths9",
  physics: "adnan-physics9",
  chemistry: "adnan-chemistry9",
  "chemistry-tech": "adnan-chemtech9",
  "general-science": "adnan-gensci9",
  english: "adnan-english9",
  "computer-science": "adnan-computer-science9",
};

export const PROFILE_SEED_TAG_PREFIX: Record<IngestProfileId, string> = {
  "biology-table": "adnan-bio9",
  maths: "adnan-maths9",
  physics: "adnan-physics9",
  chemistry: "adnan-chemistry9",
  "chemistry-tech-urdu": "adnan-chemtech9",
  "urdu-only-rtl": "adnan-chemtech9",
  "general-science": "adnan-gensci9",
  "english-split-number": "adnan-english9",
  "computer-science": "adnan-computer-science9",
};

export type BankDuplicateRow = {
  id: string;
  chapterId: string;
  stemEn: string;
  stemUr: string | null;
  syllabusTags?: string[] | null;
};

export type IngestSourceContext = {
  prefix: string | null;
  chapterNumber: number;
};

export function seedTagPrefixForSubject(slug: string | null | undefined) {
  if (!slug) return null;
  return SUBJECT_SEED_TAG_PREFIX[slug] ?? null;
}

export function seedTagPrefixForProfile(profile: string | null | undefined) {
  if (!profile) return null;
  return PROFILE_SEED_TAG_PREFIX[profile as IngestProfileId] ?? null;
}

export function sourceQuestionTag(prefix: string, chapterNumber: number, questionNumber: number) {
  return `${prefix}-ch${chapterNumber}-q${questionNumber}`;
}

export function sourceSyllabusTags(prefix: string, chapterNumber: number, questionNumber?: number) {
  const tags = [prefix];
  if (chapterNumber > 0) tags.push(`${prefix}-ch${chapterNumber}`);
  if (chapterNumber > 0 && questionNumber && questionNumber > 0) {
    tags.push(sourceQuestionTag(prefix, chapterNumber, questionNumber));
  }
  return tags;
}

export function questionNumberFromSaveRow(row: { number?: number; localId?: string }) {
  if (Number.isInteger(row.number) && Number(row.number) > 0) return Number(row.number);
  const match = String(row.localId ?? "").match(/(?:^|-)q-(\d+)$/);
  return match ? Number(match[1]) : 0;
}

export function matchBankDuplicate(
  row: { stemEn: string; stemUr: string; number?: number },
  existing: BankDuplicateRow[],
  chapterId: string,
  source?: IngestSourceContext | null,
): DuplicateMatch | null {
  const number = Number(row.number ?? 0);
  if (source?.prefix && source.chapterNumber > 0 && number > 0 && chapterId) {
    const tag = sourceQuestionTag(source.prefix, source.chapterNumber, number);
    const tagged = existing.find(
      (item) => item.chapterId === chapterId && (item.syllabusTags ?? []).includes(tag),
    );
    if (tagged) return { id: tagged.id, stemEn: tagged.stemEn, chapterId: tagged.chapterId };
  }
  return matchDuplicate(row, existing, chapterId);
}
