"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GlassCard3D } from "@/components/GlassCard3D";
import { WhatsAppShareButton } from "@/components/WhatsAppShareButton";
import { mockSharePath } from "@/lib/mock-entry";

type Exam = {
  id: string;
  title: string;
  language: string;
  durationMinutes: number;
  totalMarks: number;
  accessCode?: string;
  questionCount: number;
  curriculumName: string;
  region: string;
};

type Attempt = {
  id: string;
  studentName: string;
  studentEmail: string | null;
  studentRoll: string | null;
  submittedAt: string | null;
  score: number | null;
  totalMarks: number | null;
  percentage: string | null;
};

export default function MockListPage() {
  const [exams, setExams] = useState<Exam[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [attempts, setAttempts] = useState<Record<string, Attempt[]>>({});

  useEffect(() => {
    fetch("/api/mock")
      .then((r) => r.json())
      .then((d) => setExams(d.exams ?? []));
  }, []);

  async function loadAttempts(examId: string) {
    setOpenId((current) => (current === examId ? null : examId));
    if (attempts[examId]) return;
    const res = await fetch(`/api/mock/${examId}/attempts`);
    const data = await res.json();
    setAttempts((prev) => ({ ...prev, [examId]: data.attempts ?? [] }));
  }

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
              {exam.accessCode ? (
                <div>
                  <dt className="text-[var(--th-text-2)]">Access code</dt>
                  <dd className="font-mono font-medium text-[var(--th-text)]">{exam.accessCode}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={exam.accessCode ? mockSharePath(exam.id, exam.accessCode) : `/mock/${exam.id}`} className="btn-primary px-4 py-2 text-sm">
                Start exam
              </Link>
              <button type="button" className="btn-ghost px-4 py-2 text-sm" onClick={() => loadAttempts(exam.id)}>
                {openId === exam.id ? "Hide attempts" : "Attempts & scores"}
              </button>
              {exam.accessCode ? (
                <WhatsAppShareButton
                  share={{
                    title: exam.title,
                    subject: exam.curriculumName,
                    marks: exam.totalMarks,
                    url: mockSharePath(exam.id, exam.accessCode),
                    mockUrl: mockSharePath(exam.id, exam.accessCode),
                  }}
                />
              ) : null}
            </div>
            {openId === exam.id ? (
              <div className="mt-4 space-y-2 text-sm">
                {(attempts[exam.id] ?? []).length ? (
                  (attempts[exam.id] ?? []).map((attempt) => (
                    <div key={attempt.id} className="rounded-xl border border-[var(--th-border)] px-3 py-2">
                      <p className="font-medium text-[var(--th-text)]">{attempt.studentName}</p>
                      <p className="text-[var(--th-text-2)]">
                        {attempt.studentRoll ? `Roll ${attempt.studentRoll} · ` : ""}
                        {attempt.submittedAt
                          ? `${attempt.score ?? "—"}/${attempt.totalMarks ?? "—"} · ${attempt.percentage ?? "—"}%`
                          : "In progress"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="text-[var(--th-text-2)]">No attempts yet.</p>
                )}
              </div>
            ) : null}
          </GlassCard3D>
        ))}
      </div>
    </div>
  );
}
