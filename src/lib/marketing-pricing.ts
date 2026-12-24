export type ProposedPlan = {
  name: string;
  audience: string;
  price: string;
  period: string;
  features: string[];
};

export const PRICING_NOTE =
  "Proposed prices for planning. The repository does not define commercial plan prices, so these figures are not existing billed rates.";

export const PAKISTAN_PLANS: ProposedPlan[] = [
  {
    name: "Teacher",
    audience: "One teacher preparing board papers",
    price: "PKR 2,500",
    period: "per month, proposed",
    features: ["Paper builder", "Set A–D PDFs", "Timed mock exams"],
  },
  {
    name: "School",
    audience: "One campus, shared question bank",
    price: "PKR 15,000",
    period: "per month, proposed",
    features: ["Everything in Teacher", "School portal", "E-Sheet 2027"],
  },
  {
    name: "Campus group",
    audience: "Several campuses under one institute",
    price: "PKR 35,000",
    period: "per month, proposed",
    features: ["Everything in School", "White-label branding", "Shared syllabus hub"],
  },
];

export const KSA_PLANS: ProposedPlan[] = [
  {
    name: "Teacher",
    audience: "One teacher for Qudurat, Tahsili, or Cambridge classes",
    price: "SAR 99",
    period: "per month, proposed",
    features: ["Paper builder", "Arabic and English papers", "Timed mocks"],
  },
  {
    name: "School",
    audience: "One Saudi school",
    price: "SAR 499",
    period: "per month, proposed",
    features: ["Everything in Teacher", "School portal", "Shared bank"],
  },
];

export const UAE_PLANS: ProposedPlan[] = [
  {
    name: "Teacher",
    audience: "One teacher for Cambridge or IB classes",
    price: "AED 99",
    period: "per month, proposed",
    features: ["Paper builder", "English and Arabic papers", "Timed mocks"],
  },
  {
    name: "School",
    audience: "One UAE school",
    price: "AED 499",
    period: "per month, proposed",
    features: ["Everything in Teacher", "School portal", "Shared bank"],
  },
];
