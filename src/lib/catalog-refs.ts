import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { countries, questionTypes } from "@/db/schema";
import type { QuestionType, Region } from "./types";

const typeIds = new Map<string, string>();
const typeCodes = new Map<string, QuestionType>();

export function marketRegion(isoCode: string | null | undefined): Region {
  return isoCode === "PK" ? "PK" : "GCC";
}

export const marketRegionSql = sql<Region>`case when ${countries.isoCode} = 'PK' then 'PK' else 'GCC' end`;

export async function questionTypeId(code: string) {
  const cached = typeIds.get(code);
  if (cached) return cached;
  const row = (await db.select().from(questionTypes).where(eq(questionTypes.code, code)).limit(1))[0];
  if (!row) throw new Error(`Unknown question type: ${code}`);
  typeIds.set(code, row.id);
  typeCodes.set(row.id, row.code as QuestionType);
  return row.id;
}

export async function questionTypeCode(id: string): Promise<QuestionType> {
  const cached = typeCodes.get(id);
  if (cached) return cached;
  const row = (await db.select().from(questionTypes).where(eq(questionTypes.id, id)).limit(1))[0];
  if (!row) throw new Error(`Unknown question type id: ${id}`);
  typeIds.set(row.code, row.id);
  typeCodes.set(row.id, row.code as QuestionType);
  return row.code as QuestionType;
}

export async function countryIdForSlug(slug: string) {
  const iso =
    slug === "qudurat" || slug === "tahsili"
      ? "SA"
      : slug === "cambridge"
        ? "GB"
        : slug === "ib"
          ? "CH"
          : slug === "sat"
            ? "US"
            : "PK";
  const row = (await db.select().from(countries).where(eq(countries.isoCode, iso)).limit(1))[0];
  if (!row) throw new Error(`Country ${iso} is missing`);
  return row.id;
}
