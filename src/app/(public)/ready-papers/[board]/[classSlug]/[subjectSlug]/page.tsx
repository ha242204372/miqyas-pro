import Link from "next/link";
import { notFound } from "next/navigation";
import { ReadyJsonLd, siteUrl } from "@/components/ReadyJsonLd";
import { ReadySubjectCatalog } from "@/components/ReadySubjectCatalog";
import { loadReadySubject } from "@/lib/ready-papers";

type Props = { params: Promise<{ board: string; classSlug: string; subjectSlug: string }> };

export async function generateMetadata({ params }: Props) {
  const { board, classSlug, subjectSlug } = await params;
  const loaded = await loadReadySubject(board, classSlug, subjectSlug);
  if (!loaded) return { title: "Ready papers · Miqyas Pro" };
  return {
    title: `${loaded.subject.subjectName} ready papers · ${loaded.subject.boardLabel} ${loaded.subject.gradeName} · Miqyas Pro`,
    description: `${loaded.papers.length} ready papers for ${loaded.subject.boardLabel} ${loaded.subject.gradeName} ${loaded.subject.subjectName}, assembled from ${loaded.bankCount} bank questions.`,
    alternates: { canonical: `/ready-papers/${board}/${classSlug}/${subjectSlug}` },
  };
}

export default async function ReadySubjectPage({ params }: Props) {
  const { board, classSlug, subjectSlug } = await params;
  const loaded = await loadReadySubject(board, classSlug, subjectSlug);
  if (!loaded) notFound();
  return (
    <div className="space-y-4">
      <ReadyJsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl()}/` },
            { "@type": "ListItem", position: 2, name: "Ready Papers", item: `${siteUrl()}/ready-papers` },
            { "@type": "ListItem", position: 3, name: loaded.subject.boardLabel, item: `${siteUrl()}/ready-papers/${board}` },
            { "@type": "ListItem", position: 4, name: loaded.subject.gradeName, item: `${siteUrl()}/ready-papers/${board}/${classSlug}` },
            { "@type": "ListItem", position: 5, name: loaded.subject.subjectName, item: `${siteUrl()}/ready-papers/${board}/${classSlug}/${subjectSlug}` },
          ],
        }}
      />
      <p className="text-sm text-[var(--th-text-2)]">
        <Link href="/">Home</Link> / <Link href="/ready-papers">Ready Papers</Link> / <Link href={`/ready-papers/${board}`}>{loaded.subject.boardLabel}</Link> / <Link href={`/ready-papers/${board}/${classSlug}`}>{loaded.subject.gradeName}</Link> / {loaded.subject.subjectName}
      </p>
      <ReadySubjectCatalog
        papers={loaded.papers}
        bankCount={loaded.bankCount}
        chapterCount={loaded.chapters.length}
        boardLabel={loaded.subject.boardLabel}
        gradeName={loaded.subject.gradeName}
        subjectName={loaded.subject.subjectName}
      />
    </div>
  );
}
