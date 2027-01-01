import { GuideShell } from "@/components/GuideShell";
import { POSITIONING } from "@/lib/marketing-pricing";

export default function QuduratGuidePage() {
  return (
    <GuideShell title="Qudurat mock exam for schools">
      <p>{POSITIONING}</p>
      <p>
        For Saudi schools and centers, Miqyas Pro is positioned for teachers and institutions, in English and Arabic, with recommended SAR planning prices.
        Student prep apps in the 24 Dec 2026 scan sell mainly to students. This page quotes only those dated public claims.
      </p>
      <h2 className="text-lg font-semibold text-[var(--th-text)]">Dated public claims</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Qader (24 Dec 2026) describes “منصة تعليمية ذكية تساعد الطالب على الاستعداد لاختبارات القدرات والتحصيلي وSTEP” and lists student, parent, teacher, and school roles. Pricing was not public.</li>
        <li>Najmy (24 Dec 2026) says “Free Qudrat & Tahsili mock exams — no sign-up needed” and lists Starter SAR 64/month, Star Pass SAR 259/month, and Galaxy SAR 649/month.</li>
        <li>Dal (24 Dec 2026) claims “+100,000” students and a test simulator. Pricing was not visible.</li>
        <li>Yimnak (24 Dec 2026) lists SAR 79/month and SAR 179/3 months, “بدون تجديد تلقائي”.</li>
        <li>Qudurat Pro (24 Dec 2026) describes “اختبار قدرات تجريبي أسبوعي” and says teachers add students. Pricing was not seen.</li>
        <li>iQudrah (24 Dec 2026) lists SAR 15/month and a full timed simulation, with no auto-renew.</li>
      </ul>
      <p>
        Recommended Miqyas Pro planning prices for Saudi Arabia, dated 23 Dec 2026: Student Mock Pass SAR 49/month, SAR 129/3 months, or SAR 249/year; School / Center SAR 1,800/year for 10 teacher seats. These are not billed rates.
      </p>
    </GuideShell>
  );
}
