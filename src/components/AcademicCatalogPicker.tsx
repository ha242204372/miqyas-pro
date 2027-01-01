"use client";

import type { CatalogCurriculum, CatalogGrade, CatalogSubject } from "@/lib/types";

export type CatalogSelection = {
  curriculum: CatalogCurriculum | null;
  grade: CatalogGrade | null;
  subject: CatalogSubject | null;
};

export function pickCatalogSelection(
  catalog: CatalogCurriculum[],
  curriculumId: string,
  gradeId: string,
  subjectId: string,
): CatalogSelection {
  const curriculum =
    catalog.find((item) => item.id === curriculumId) ??
    catalog.find((item) => item.slug === "ptb") ??
    catalog.find((item) => item.region === "PK") ??
    catalog[0] ??
    null;
  const grade =
    curriculum?.grades.find((item) => item.id === gradeId) ??
    curriculum?.grades.find((item) => item.slug === "9") ??
    curriculum?.grades[0] ??
    null;
  const subject =
    grade?.subjects.find((item) => item.id === subjectId) ??
    grade?.subjects.find((item) => item.slug === "biology") ??
    grade?.subjects[0] ??
    null;
  return { curriculum, grade, subject };
}

export function AcademicCatalogPicker({
  catalog,
  curriculumId,
  gradeId,
  subjectId,
  onChange,
}: {
  catalog: CatalogCurriculum[];
  curriculumId: string;
  gradeId: string;
  subjectId: string;
  onChange: (next: { curriculumId: string; gradeId: string; subjectId: string }) => void;
}) {
  const selected = pickCatalogSelection(catalog, curriculumId, gradeId, subjectId);
  const grades = selected.curriculum?.grades ?? [];
  const subjects = selected.grade?.subjects ?? [];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Board</span>
        <select
          className="w-full rounded-xl px-3 py-2"
          value={selected.curriculum?.id ?? ""}
          onChange={(event) => {
            const curriculum = catalog.find((item) => item.id === event.target.value) ?? null;
            const grade = curriculum?.grades.find((item) => item.slug === "9") ?? curriculum?.grades[0];
            const subject = grade?.subjects.find((item) => item.slug === "biology") ?? grade?.subjects[0];
            onChange({
              curriculumId: curriculum?.id ?? "",
              gradeId: grade?.id ?? "",
              subjectId: subject?.id ?? "",
            });
          }}
        >
          {catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Class</span>
        <select
          className="w-full rounded-xl px-3 py-2"
          value={selected.grade?.id ?? ""}
          onChange={(event) => {
            const grade = grades.find((item) => item.id === event.target.value) ?? null;
            const subject = grade?.subjects.find((item) => item.slug === "biology") ?? grade?.subjects[0];
            onChange({
              curriculumId: selected.curriculum?.id ?? "",
              gradeId: grade?.id ?? "",
              subjectId: subject?.id ?? "",
            });
          }}
        >
          {grades.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nameEn}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">Subject</span>
        <select
          className="w-full rounded-xl px-3 py-2"
          value={selected.subject?.id ?? ""}
          onChange={(event) =>
            onChange({
              curriculumId: selected.curriculum?.id ?? "",
              gradeId: selected.grade?.id ?? "",
              subjectId: event.target.value,
            })
          }
        >
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nameEn}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
