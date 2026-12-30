import { GuideShell } from "@/components/GuideShell";
import { POSITIONING } from "@/lib/marketing-pricing";

export default function CambridgeGuidePage() {
  return (
    <GuideShell title="Cambridge O/A Level paper generator">
      <p>{POSITIONING}</p>
      <p>
        Miqyas Pro builds Cambridge IGCSE, O Level, and A Level papers from the same bank used for timed online mocks.
        Export is PDF. This page quotes only public claims recorded in the 23–24 Dec 2026 research.
      </p>
      <h2 className="text-lg font-semibold text-[var(--th-text)]">Dated public claims</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>GeneratePaper (24 Dec 2026) lists “Cambridge O/A Level (optional)” among supported boards, offers “Online Tests: Practice and instant scoring”, and Teacher Pro advertises “Create Set A, Set B, and Set C”.</li>
        <li>Muallim.org (24 Dec 2026) lists Cambridge/O-Level as “(Coming Soon)”.</li>
        <li>exam-mate (24 Dec 2026) describes itself as “The Best online International School exam tool” and lists teacher and school pricing.</li>
        <li>Tutopiya for Teachers (24 Dec 2026) describes a “Free IGCSE & A Level Test Builder for Teachers”.</li>
        <li>Dynamic Papers (24 Dec 2026) offers “Free Past Paper Worksheets, Timed Mocks and Mark Schemes”.</li>
        <li>AssessPrep (24 Dec 2026) describes an “AI-Powered Assessment Platform for Schools” and says it is “Trusted by 800+ schools”.</li>
        <li>Edform (24 Dec 2026) describes a “Free IGCSE test maker — Cambridge exam-style questions”.</li>
      </ul>
      <p>
        GeneratePaper’s public Teacher Pro price on 24 Dec 2026 was Rs 1,000/month or Rs 10,000/year. exam-mate listed teachers at USD 25 for 1 month and USD 240 for 12 months, and schools at USD 1,100/year for 10 accounts.
      </p>
    </GuideShell>
  );
}
