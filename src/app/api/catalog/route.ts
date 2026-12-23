import { db } from "@/db";
import { chapters, curricula, grades, subjects } from "@/db/schema";
import { json, withUser } from "@/lib/http";
import type { CatalogCurriculum } from "@/lib/types";

export async function GET() {
  const auth = await withUser();
  if (auth.response) return auth.response;

  const [cRows, gRows, sRows, chRows] = await Promise.all([
    db.select().from(curricula),
    db.select().from(grades),
    db.select().from(subjects),
    db.select().from(chapters),
  ]);

  const catalog: CatalogCurriculum[] = cRows
    .map((c) => ({
      id: c.id,
      slug: c.slug,
      region: c.region,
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
                  smartSyllabusStatus: ch.smartSyllabusStatus,
                })),
            })),
        })),
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));

  return json({ catalog });
}
