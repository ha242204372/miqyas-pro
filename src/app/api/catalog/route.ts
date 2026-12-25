import { db } from "@/db";
import { chapters, countries, curricula, grades, subjects } from "@/db/schema";
import { marketRegion } from "@/lib/catalog-refs";
import { json, withUser } from "@/lib/http";
import type { CatalogCurriculum } from "@/lib/types";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;

  const [cRows, countryRows, gRows, sRows, chRows] = await Promise.all([
    db.select().from(curricula),
    db.select().from(countries),
    db.select().from(grades),
    db.select().from(subjects),
    db.select().from(chapters),
  ]);
  const countryById = new Map(countryRows.map((country) => [country.id, country]));

  const catalog: CatalogCurriculum[] = cRows
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      region: marketRegion(countryById.get(c.countryId)?.isoCode),
      nameEn: c.nameEn,
      nameAr: c.nameAr,
      nameUr: c.nameUr,
      grades: gRows
        .filter((g) => g.curriculumId === c.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((g) => ({
          id: g.id,
          slug: g.slug,
          nameEn: g.nameEn,
          nameAr: g.nameAr,
          nameUr: g.nameUr,
          subjects: sRows
            .filter((s) => s.gradeId === g.id)
            .map((s) => ({
              id: s.id,
              slug: s.slug,
              nameEn: s.nameEn,
              nameAr: s.nameAr,
              nameUr: s.nameUr,
              chapters: chRows
                .filter((ch) => ch.subjectId === s.id)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((ch) => ({
                  id: ch.id,
                  slug: ch.slug,
                  nameEn: ch.nameEn,
                  nameAr: ch.nameAr,
                  nameUr: ch.nameUr,
                  sortOrder: ch.sortOrder,
                  smartSyllabusStatus: ch.smartSyllabusStatus,
                })),
            })),
        })),
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));

  return json({ catalog });
}
