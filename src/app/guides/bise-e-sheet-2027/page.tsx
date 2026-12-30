import Link from "next/link";
import { GuideShell } from "@/components/GuideShell";

export default function ESheetGuidePage() {
  return (
    <GuideShell title="BISE E-Sheet 2027">
      <p>
        Miqyas Pro includes a public Punjab Boards E-Sheet 2027 sample. The sheet can be opened without login, and the sample PDF downloads without login.
        Paper export remains PDF.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/e-sheet" className="btn-primary px-3 py-2">Open the E-Sheet</Link>
        <a href="/api/public/samples/e-sheet" className="btn-ghost px-3 py-2">Download E-Sheet PDF</a>
      </div>
      <h2 className="text-lg font-semibold text-[var(--th-text)]">Dated public claims</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>PaperBanao (24 Dec 2026) describes itself as “Free Online Paper Generator in Pakistan.” and offers a free E-Sheet 2027.</li>
        <li>Correction recorded 23 Dec 2026: PaperBanao E-Sheet 2027 is an interactive custom-logo generator, not only a static booklet (paperbanao.app/e-sheet).</li>
        <li>Correction recorded 23 Dec 2026: after a PaperBanao plan ends, saved papers are hidden from the account and restored on renewal. They are not wiped monthly. The pricing page says they are “hidden from your account, never deleted”.</li>
        <li>PaperPoint (24 Dec 2026) public test series offers docx and pdf. Miqyas Pro’s chosen export for papers is PDF.</li>
        <li>paktestsolutions.com and paktestsolution.com are two domains. On 24 Dec 2026 the plural site said “Build better test papers. In minutes.” and offered a 15-day free join. The singular site listed Rs 6,000/3 months, Rs 10,000/6 months, and Rs 12,000/year.</li>
        <li>GenAutoPaper (24 Dec 2026) lists capped 150/200/300 paper plans at Rs 3,500–5,000 and PDF download.</li>
      </ul>
    </GuideShell>
  );
}
