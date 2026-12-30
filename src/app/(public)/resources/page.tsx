import { ResourcesHub } from "@/components/ResourcesHub";

export const metadata = {
  title: "Academic Resources Hub · Miqyas Pro",
  description:
    "TutorsHubs academic resources: pairing schemes, smart syllabus, ready papers, OMR e-sheets, planners, date sheets, and certificates.",
  alternates: { canonical: "/resources" },
};

export default function ResourcesPage() {
  return <ResourcesHub />;
}
