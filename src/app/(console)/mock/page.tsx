"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";

type Exam = {
  id: string;
  title: string;
  language: string;
  durationMinutes: number;
  totalMarks: number;
  accessCode: string;
  questionCount: number;
  curriculumName: string;
  region: string;
};

export default function MockListPage() {
  const [exams, setExams] = useState<Exam[]>([]);

  useEffect(() => {
    fetch("/api/mock")
      .then((r) => r.json())
      .then((d) => setExams(d.exams ?? []));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--th-accent)]">Online mocks</p>
        <h1 className="text-2xl font-bold text-[var(--th-text)]">Timed GCC & Pakistan exams</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {exams.map((exam) => (
          <GlassCard3D key={exam.id} className="p-5">
            <p className="text-xs font-semibold uppercase text-[var(--th-accent-2)]">
              {exam.region} · {exam.language.toUpperCase()}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-[var(--th-text)]">{exam.title}</h2>
            <p className="text-sm text-[var(--th-text-2)]">{exam.curriculumName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-[var(--th-text-2)]">Duration</dt>
                <dd className="font-medium text-[var(--th-text)]">{exam.durationMinutes} min</dd>
              </div>
              <div>
                <dt className="text-[var(--th-text-2)]">Questions</dt>
                <dd className="font-medium text-[var(--th-text)]">{exam.questionCount}</dd>
              </div>
              <div>
                <dt className="text-[var(--th-text-2)]">Marks</dt>
                <dd className="font-medium text-[var(--th-text)]">{exam.totalMarks}</dd>
              </div>
              <div>
                <dt className="text-[var(--th-text-2)]">Access code</dt>
                <dd className="font-mono font-medium text-[var(--th-text)]">{exam.accessCode}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/mock/${exam.id}`} className="btn-primary px-4 py-2 text-sm">
                Start exam
              </Link>
              <WhatsAppShareButton
                share={{
                  title: exam.title,
                  subject: exam.curriculumName,
                  marks: exam.totalMarks,
                  url: typeof window !== "undefined" ? `${window.location.origin}/mock/${exam.id}` : `/mock/${exam.id}`,
                  mockUrl: typeof window !== "undefined" ? `${window.location.origin}/mock/${exam.id}` : `/mock/${exam.id}`,
                }}
              />
            </div>
          </GlassCard3D>
        ))}
      </div>
    </div>
  );
}
