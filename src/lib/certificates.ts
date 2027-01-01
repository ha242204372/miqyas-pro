import { interpolateCitation, type CertificateRecipient } from "@/lib/certificate-csv";

export type CertificateTemplateId = "excellence" | "position" | "attendance" | "completion";
export type CertificateMedium = "en" | "ur" | "dual";
export type CertificateOrientation = "landscape" | "portrait";

export type CertificateStudio = {
  template: CertificateTemplateId;
  medium: CertificateMedium;
  schoolName: string;
  subtitle: string;
  awardTitle: string;
  citation: string;
  date: string;
  principalLabel: string;
  teacherLabel: string;
  orientation: CertificateOrientation;
};

export const CERTIFICATE_TEMPLATES: { id: CertificateTemplateId; label: string; awardEn: string; awardUr: string }[] = [
  { id: "excellence", label: "Academic Excellence", awardEn: "Certificate of Academic Excellence", awardUr: "تعلیمی امتیاز کا سرٹیفکیٹ" },
  { id: "position", label: "Position Holder (1st / 2nd / 3rd)", awardEn: "Certificate of Position Holder", awardUr: "پوزیشن ہولڈر سرٹیفکیٹ" },
  { id: "attendance", label: "Best Attendance", awardEn: "Certificate of Best Attendance", awardUr: "بہترین حاضری کا سرٹیفکیٹ" },
  { id: "completion", label: "Course Completion", awardEn: "Certificate of Course Completion", awardUr: "کورس مکمل کرنے کا سرٹیفکیٹ" },
];

export const DEFAULT_CITATION =
  "This is to certify that {{name}} of {{class}} (Roll No. {{rollNo}}) has been awarded this honour {{position}}.";

export const DEFAULT_CITATION_UR =
  "تصدیق کی جاتی ہے کہ {{name}} جماعت {{class}} (رول نمبر {{rollNo}}) کو یہ اعزاز {{position}} دیا گیا ہے۔";

export function defaultCertificateStudio(): CertificateStudio {
  return {
    template: "excellence",
    medium: "dual",
    schoolName: "Miqyas Demo Academy",
    subtitle: "Lahore, Pakistan",
    awardTitle: "Certificate of Academic Excellence",
    citation: DEFAULT_CITATION,
    date: "2026-12-15",
    principalLabel: "Principal",
    teacherLabel: "Class Teacher",
    orientation: "landscape",
  };
}

export function templateAward(template: CertificateTemplateId, medium: CertificateMedium) {
  const found = CERTIFICATE_TEMPLATES.find((item) => item.id === template) ?? CERTIFICATE_TEMPLATES[0];
  if (medium === "ur") return found.awardUr;
  if (medium === "dual") return `${found.awardEn} · ${found.awardUr}`;
  return found.awardEn;
}

export function citationPositionPhrase(position: string, medium: CertificateMedium = "en") {
  const value = position.trim();
  if (!value) return "";
  if (medium === "ur") return value;
  return `with ${value} position`;
}

function tidyCitation(text: string) {
  return text.replace(/\s+([.۔])/g, "$1").replace(/[ \t]{2,}/g, " ").trim();
}

export function renderCertificateCitation(studio: CertificateStudio, recipient: CertificateRecipient) {
  const urdu = studio.medium === "ur";
  const source = urdu ? DEFAULT_CITATION_UR : studio.citation || DEFAULT_CITATION;
  return tidyCitation(
    interpolateCitation(source, {
      ...recipient,
      position: citationPositionPhrase(recipient.position, urdu ? "ur" : "en"),
    }),
  );
}

export const EMPTY_RECIPIENT: CertificateRecipient = {
  name: "Ayesha Khan",
  rollNo: "101",
  className: "9th Biology",
  position: "1st",
  remarks: "Academic Excellence",
};
