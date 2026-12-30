import type { CatalogCurriculum } from "@/lib/types";

export async function fetchAcademicCatalog(): Promise<CatalogCurriculum[]> {
  const res = await fetch("/api/catalog");
  if (!res.ok) return [];
  const data = (await res.json()) as { catalog?: CatalogCurriculum[] };
  return Array.isArray(data.catalog) ? data.catalog : [];
}
