import Link from "next/link";
import { notFound } from "next/navigation";
import { listReadyCatalog } from "@/lib/ready-papers";

type Props = { params: Promise<{ board: string; classSlug: string }> };

export async function generateMetadata({ params }: Props) {
  const { board, classSlug } = await params;
  return {
    title: `${board} ${classSlug} ready papers · Miqyas Pro`,
    description: `Subject ready papers for ${board} ${classSlug}.`,
    alternates: { canonical: `/ready-papers/${board}/${classSlug}` },
  };
}

export default async function ReadyClassPage({ params }: Props) {
  const { board, classSlug } = await params;
  const catalog = await listReadyCatalog();
  const match = catalog.find((item) => item.curriculumSlug === board);
  const grade = match?.grades.find((item) => item.classSlug === classSlug);
  if (!match || !grade) notFound();
  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--th-text-2)]">
        <Link href="/ready-papers">Ready Papers</Link> / <Link href={match.href}>{match.boardLabel}</Link> / {grade.gradeName}
      </p>
      <h1 className="text-3xl font-bold text-[var(--th-text)]">{grade.gradeName}</h1>
      <div className="grid gap-3 md:grid-cols-2">
        {grade.subjects.map((subject) => (
          <Link key={subject.subjectSlug} href={subject.href} className="glass-panel block p-5">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">{subject.subjectName}</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">{subject.paperCount} papers · {subject.chapterCount} chapters · {subject.questionCount} questions</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
