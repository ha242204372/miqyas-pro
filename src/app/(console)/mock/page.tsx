"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";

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
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-200">Online mocks</p>
        <h1 className="text-2xl font-bold text-white">Timed GCC & Pakistan exams</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {exams.map((exam) => (
          <GlassCard3D key={exam.id} className="p-5">
            <p className="text-xs font-semibold uppercase text-emerald-200">
              {exam.region} · {exam.language.toUpperCase()}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">{exam.title}</h2>
            <p className="text-sm text-slate-300">{exam.curriculumName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-slate-400">Duration</dt>
                <dd className="font-medium text-white">{exam.durationMinutes} min</dd>
              </div>
              <div>
                <dt className="text-slate-400">Questions</dt>
                <dd className="font-medium text-white">{exam.questionCount}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Marks</dt>
                <dd className="font-medium text-white">{exam.totalMarks}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Access code</dt>
                <dd className="font-mono font-medium text-white">{exam.accessCode}</dd>
              </div>
            </dl>
            <Link href={`/mock/${exam.id}`} className="btn-primary mt-4 px-4 py-2 text-sm">
              Start exam
            </Link>
          </GlassCard3D>
        ))}
      </div>
    </div>
  );
}
