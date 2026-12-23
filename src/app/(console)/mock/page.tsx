"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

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
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700">Online mocks</p>
        <h1 className="text-2xl font-bold">Timed GCC & Pakistan exams</h1>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {exams.map((exam) => (
          <article key={exam.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <p className="text-xs font-semibold uppercase text-emerald-700">
              {exam.region} · {exam.language.toUpperCase()}
            </p>
            <h2 className="mt-1 text-lg font-semibold">{exam.title}</h2>
            <p className="text-sm text-slate-500">{exam.curriculumName}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <div>
                <dt className="text-slate-500">Duration</dt>
                <dd className="font-medium">{exam.durationMinutes} min</dd>
              </div>
              <div>
                <dt className="text-slate-500">Questions</dt>
                <dd className="font-medium">{exam.questionCount}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Marks</dt>
                <dd className="font-medium">{exam.totalMarks}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Access code</dt>
                <dd className="font-mono font-medium">{exam.accessCode}</dd>
              </div>
            </dl>
            <Link
              href={`/mock/${exam.id}`}
              className="mt-4 inline-flex rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Start exam
            </Link>
          </article>
        ))}
      </div>
    </div>
  );
}
