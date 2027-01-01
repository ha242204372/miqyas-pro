import { db } from "@/db";
import { academyClasses, chapters, countries, curricula, grades, subjects } from "@/db/schema";
import { marketRegion } from "@/lib/catalog-refs";
import type { CatalogCurriculum } from "@/lib/types";

export async function loadCatalog(viewerInstituteId?: string | null): Promise<CatalogCurriculum[]> {
  const [cRows, countryRows, gRows, sRows, chRows, classRows] = await Promise.all([
    db.select().from(curricula),
    db.select().from(countries),
    db.select().from(grades),
    db.select().from(subjects),
    db.select().from(chapters),
    db.select().from(academyClasses),
  ]);
  const countryById = new Map(countryRows.map((country) => [country.id, country]));
  const archivedGradeIds = new Set(classRows.filter((row) => row.archivedAt).map((row) => row.gradeId));
  const visibleGrades = gRows.filter((grade) => {
    if (archivedGradeIds.has(grade.id)) return false;
    if (!grade.ownerInstituteId) return true;
    return Boolean(viewerInstituteId) && grade.ownerInstituteId === viewerInstituteId;
  });

  return cRows
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      region: marketRegion(countryById.get(c.countryId)?.isoCode),
      nameEn: c.nameEn,
      nameAr: c.nameAr,
      nameUr: c.nameUr,
      grades: visibleGrades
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
}
