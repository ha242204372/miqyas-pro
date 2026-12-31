import { INGEST_PROFILES, type IngestProfileId } from "@/lib/ingest/types";

export type ProfileInfo = {
  id: IngestProfileId;
  label: string;
  script: string;
  subjects: string[];
};

export const PROFILE_REGISTRY: ProfileInfo[] = [
  { id: "biology-table", label: "Biology table", script: "extract-biology-mcqs.py", subjects: ["biology"] },
  { id: "maths", label: "Mathematics", script: "extract-mathematics-mcqs.py", subjects: ["mathematics"] },
  { id: "physics", label: "Physics", script: "extract-physics-mcqs.py", subjects: ["physics"] },
  { id: "chemistry", label: "Chemistry", script: "extract-chemistry-mcqs.py", subjects: ["chemistry"] },
  {
    id: "chemistry-tech-urdu",
    label: "Chemistry-Tech Urdu",
    script: "extract-chemistry-tech-mcqs.py",
    subjects: ["chemistry-tech"],
  },
  {
    id: "general-science",
    label: "General Science",
    script: "extract-general-science-mcqs.py",
    subjects: ["general-science"],
  },
  {
    id: "english-split-number",
    label: "English",
    script: "extract-english-mcqs.py",
    subjects: ["english"],
  },
  {
    id: "urdu-only-rtl",
    label: "Urdu-only RTL",
    script: "extract-chemistry-tech-mcqs.py",
    subjects: ["chemistry-tech"],
  },
  {
    id: "computer-science",
    label: "Computer Science",
    script: "extract-computer-science-mcqs.py",
    subjects: ["computer-science"],
  },
];

const SUBJECT_TO_PROFILE: Record<string, IngestProfileId> = {
  biology: "biology-table",
  mathematics: "maths",
  maths: "maths",
  physics: "physics",
  chemistry: "chemistry",
  "chemistry-tech": "chemistry-tech-urdu",
  "general-science": "general-science",
  english: "english-split-number",
  "computer-science": "computer-science",
};

export function isProfileId(value: string | null | undefined): value is IngestProfileId {
  return Boolean(value && (INGEST_PROFILES as readonly string[]).includes(value));
}

export function profileForSubject(slug: string | null | undefined): IngestProfileId | null {
  if (!slug) return null;
  return SUBJECT_TO_PROFILE[slug] ?? null;
}

export function listProfiles() {
  return PROFILE_REGISTRY.map(({ id, label, subjects }) => ({ id, label, subjects }));
}
