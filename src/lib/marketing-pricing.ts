export type ProposedPlan = {
  name: string;
  audience: string;
  prices: string[];
  features: string[];
};

export const PRICING_NOTE =
  "Recommended / proposed planning prices from the 23 Dec 2026 internal recommendations. These are not billed rates.";

export const POSITIONING =
  "One Bank, Two Outputs: Print-Ready Board Papers + Instant Online Timed Mocks.";

export const PAKISTAN_PLANS: ProposedPlan[] = [
  {
    name: "Teacher Pro",
    audience: "One teacher preparing board papers and timed mocks",
    prices: ["PKR 1,000/month", "PKR 9,000/year"],
    features: ["Print-ready board papers", "Set A–D PDFs", "Timed online mocks"],
  },
  {
    name: "School / Academy",
    audience: "A school or academy sharing one question bank",
    prices: ["PKR 15,000/year (10 teachers)", "PKR 25,000/year (30 teachers)"],
    features: ["Teacher Pro for the listed seats", "School portal", "E-Sheet 2027"],
  },
  {
    name: "Student Mock Pass",
    audience: "One student taking timed mocks",
    prices: ["PKR 500/month", "PKR 3,500/year"],
    features: ["Timed mocks", "Instant score", "Parent scorecard"],
  },
];

export const KSA_PLANS: ProposedPlan[] = [
  {
    name: "Student Mock Pass",
    audience: "One student preparing with timed mocks",
    prices: ["SAR 49/month", "SAR 129/3 months", "SAR 249/year"],
    features: ["Timed mocks", "English and Arabic", "Parent scorecard"],
  },
  {
    name: "School / Center",
    audience: "A Saudi school or center with teacher seats",
    prices: ["SAR 1,800/year (10 teacher seats)"],
    features: ["Teacher seats", "Shared bank", "School portal"],
  },
];

export const UAE_PLANS: ProposedPlan[] = [
  {
    name: "Student Mock Pass",
    audience: "One student preparing with timed mocks",
    prices: ["AED 35/month", "AED 299/year"],
    features: ["Timed mocks", "English and Arabic", "Parent scorecard"],
  },
  {
    name: "School / Center",
    audience: "A UAE school or center with teacher seats",
    prices: ["AED 1,800/year (10 seats)", "AED 3,500/year (25 seats)"],
    features: ["Teacher seats", "Shared bank", "School portal"],
  },
];
