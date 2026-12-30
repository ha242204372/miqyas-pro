import Link from "next/link";
import { notFound } from "next/navigation";
import { listReadyCatalog } from "@/lib/ready-papers";

type Props = { params: Promise<{ board: string }> };

export async function generateMetadata({ params }: Props) {
  const { board } = await params;
  const catalog = await listReadyCatalog();
  const match = catalog.find((item) => item.curriculumSlug === board);
  return {
    title: match ? `${match.boardLabel} ready papers · Miqyas Pro` : "Ready papers · Miqyas Pro",
    description: match ? `Ready papers for ${match.boardLabel}, grouped by class and subject.` : "Ready papers",
    alternates: { canonical: `/ready-papers/${board}` },
  };
}

export default async function ReadyBoardPage({ params }: Props) {
  const { board } = await params;
  const catalog = await listReadyCatalog();
  const match = catalog.find((item) => item.curriculumSlug === board);
  if (!match) notFound();
  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--th-text-2)]"><Link href="/ready-papers">Ready Papers</Link> / {match.boardLabel}</p>
      <h1 className="text-3xl font-bold text-[var(--th-text)]">{match.boardLabel}</h1>
      <div className="grid gap-3 md:grid-cols-2">
        {match.grades.map((grade) => (
          <Link key={grade.classSlug} href={grade.href} className="glass-panel block p-5">
            <h2 className="text-xl font-semibold text-[var(--th-text)]">{grade.gradeName}</h2>
            <p className="mt-1 text-sm text-[var(--th-text-2)]">{grade.subjectCount} subjects · {grade.paperCount} papers</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
