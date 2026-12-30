import Link from "next/link";
import { notFound } from "next/navigation";
import { ReadyJsonLd, siteUrl } from "@/components/ReadyJsonLd";
import { ReadyPaperStudio } from "@/components/ReadyPaperStudio";
import { loadReadyPaper } from "@/lib/ready-papers";

type Props = { params: Promise<{ board: string; classSlug: string; subjectSlug: string; paperSlug: string }> };

export async function generateMetadata({ params }: Props) {
  const { board, classSlug, subjectSlug, paperSlug } = await params;
  const loaded = await loadReadyPaper(board, classSlug, subjectSlug, paperSlug);
  if (!loaded) return { title: "Ready paper · Miqyas Pro" };
  return {
    title: `${loaded.summary.title} · ${loaded.subject.subjectName} · Miqyas Pro`,
    description: `${loaded.summary.title} for ${loaded.subject.boardLabel} ${loaded.subject.gradeName} ${loaded.subject.subjectName}. ${loaded.summary.marks} marks, ${loaded.summary.questionCount} questions.`,
    alternates: { canonical: `/ready-papers/${board}/${classSlug}/${subjectSlug}/${paperSlug}` },
  };
}

export default async function ReadyPaperDetailPage({ params }: Props) {
  const { board, classSlug, subjectSlug, paperSlug } = await params;
  const loaded = await loadReadyPaper(board, classSlug, subjectSlug, paperSlug);
  if (!loaded) notFound();
  return (
    <div className="space-y-4">
      <ReadyJsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl()}/` },
              { "@type": "ListItem", position: 2, name: "Ready Papers", item: `${siteUrl()}/ready-papers` },
              { "@type": "ListItem", position: 3, name: loaded.subject.boardLabel, item: `${siteUrl()}/ready-papers/${board}` },
              { "@type": "ListItem", position: 4, name: loaded.subject.gradeName, item: `${siteUrl()}/ready-papers/${board}/${classSlug}` },
              { "@type": "ListItem", position: 5, name: loaded.subject.subjectName, item: `${siteUrl()}/ready-papers/${board}/${classSlug}/${subjectSlug}` },
              { "@type": "ListItem", position: 6, name: loaded.summary.title, item: `${siteUrl()}/ready-papers/${board}/${classSlug}/${subjectSlug}/${paperSlug}` },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "LearningResource",
            name: loaded.summary.title,
            description: `${loaded.summary.marks} marks, ${loaded.summary.questionCount} questions.`,
            educationalLevel: loaded.subject.gradeName,
            learningResourceType: "Exam paper",
            inLanguage: ["en", "ur"],
          },
        ]}
      />
      <p className="text-sm text-[var(--th-text-2)]">
        <Link href="/">Home</Link> / <Link href="/ready-papers">Ready Papers</Link> / <Link href={`/ready-papers/${board}`}>{loaded.subject.boardLabel}</Link> / <Link href={`/ready-papers/${board}/${classSlug}`}>{loaded.subject.gradeName}</Link> / <Link href={`/ready-papers/${board}/${classSlug}/${subjectSlug}`}>{loaded.subject.subjectName}</Link> / {loaded.summary.title}
      </p>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">{loaded.subject.boardLabel} · {loaded.subject.gradeName}</p>
        <h1 className="text-3xl font-bold text-[var(--th-text)]">{loaded.summary.title}</h1>
      </div>
      <ReadyPaperStudio
        paper={loaded.paper}
        summary={loaded.summary}
        subject={loaded.subject}
        related={loaded.papers.filter((paper) => paper.slug !== paperSlug)}
      />
    </div>
  );
}
