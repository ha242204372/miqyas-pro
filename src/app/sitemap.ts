import type { MetadataRoute } from "next";
import { listReadyCatalog } from "@/lib/ready-papers";
import { siteUrl } from "@/components/ReadyJsonLd";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const catalog = await listReadyCatalog();
  const entries: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/ready-papers`, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/pakistan`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/resources`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${base}/syllabus-planner`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/date-sheet`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/revision-planner`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/certificates`, changeFrequency: "monthly", priority: 0.6 },
  ];
  for (const board of catalog) {
    entries.push({ url: `${base}${board.href}`, changeFrequency: "weekly", priority: 0.8 });
    for (const grade of board.grades) {
      entries.push({ url: `${base}${grade.href}`, changeFrequency: "weekly", priority: 0.7 });
      for (const subject of grade.subjects) {
        entries.push({ url: `${base}${subject.href}`, changeFrequency: "weekly", priority: 0.8 });
        const { loadReadySubject } = await import("@/lib/ready-papers");
        const loaded = await loadReadySubject(board.curriculumSlug, grade.classSlug, subject.subjectSlug);
        for (const paper of loaded?.papers ?? []) {
          entries.push({ url: `${base}${paper.href}`, changeFrequency: "weekly", priority: 0.7 });
        }
      }
    }
  }
  return entries;
}
