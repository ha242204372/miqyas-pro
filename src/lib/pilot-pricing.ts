export const PLACEHOLDER_TAG = "Placeholder, Adnan to set";

export type PilotPlanId = "teacher_pilot" | "academy_pilot" | "academy_pilot_yearly";

export type PilotPlan = {
  id: PilotPlanId;
  name: string;
  audience: string;
  recommended: boolean;
  price: string | null;
  period: string;
  features: string[];
};

export type TrialLimits = {
  paperLimit: number | null;
  importAllowed: boolean | null;
  downloadAfterTrial: boolean | null;
};

function envText(name: string) {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

function envNumber(name: string) {
  const raw = envText(name);
  if (raw === null) return null;
  const numeric = Number(raw);
  return Number.isFinite(numeric) ? numeric : null;
}

function envBool(name: string) {
  const raw = envText(name)?.toLowerCase();
  if (!raw) return null;
  if (raw === "1" || raw === "true" || raw === "yes") return true;
  if (raw === "0" || raw === "false" || raw === "no") return false;
  return null;
}

export function loadPilotPricing() {
  const plans: PilotPlan[] = [
    {
      id: "teacher_pilot",
      name: "Teacher pilot",
      audience: "One teacher",
      recommended: false,
      price: envText("PILOT_TEACHER_PRICE"),
      period: "month",
      features: ["Paper builder and question bank", "Smart Import into your own bank", "Online timed mocks"],
    },
    {
      id: "academy_pilot",
      name: "Academy pilot",
      audience: "One academy, all branches",
      recommended: true,
      price: envText("PILOT_ACADEMY_PRICE"),
      period: "month",
      features: ["Everything in Teacher pilot", "Private academy bank shared by branches", "Admin and teacher accounts"],
    },
    {
      id: "academy_pilot_yearly",
      name: "Academy pilot yearly",
      audience: "One academy, billed yearly",
      recommended: false,
      price: envText("PILOT_ACADEMY_YEARLY_PRICE"),
      period: "year",
      features: ["Same as Academy pilot", "Renewal terms come from config"],
    },
  ];

  const limits: TrialLimits = {
    paperLimit: envNumber("PILOT_TRIAL_PAPER_LIMIT"),
    importAllowed: envBool("PILOT_TRIAL_IMPORT_ALLOWED"),
    downloadAfterTrial: envBool("PILOT_TRIAL_DOWNLOAD_AFTER_END"),
  };

  return {
    plans,
    trialDays: envNumber("PILOT_TRIAL_DAYS"),
    // PILOT_TRIAL_DAYS is the live trial length. Adnan sets it.
    // Signup uses 14 days when the env var is unset.
    signupTrialDays: signupTrialDays(),
    renewal: envText("PILOT_RENEWAL_TERMS"),
    refund: envText("PILOT_REFUND_POLICY"),
    paymentDetails: envText("PILOT_PAYMENT_DETAILS"),
    confirmationTime: envText("PILOT_CONFIRMATION_TIME"),
    limits,
    hasAnyLimit: limits.paperLimit !== null || limits.importAllowed !== null || limits.downloadAfterTrial !== null,
  };
}

export type PilotPricing = ReturnType<typeof loadPilotPricing>;

export function planById(id: string) {
  return loadPilotPricing().plans.find((plan) => plan.id === id) ?? null;
}

/** Trial length for a newly signed-up academy. Defaults to 14 days when PILOT_TRIAL_DAYS is unset. Adnan sets the live value. */
export function signupTrialDays() {
  const configured = envNumber("PILOT_TRIAL_DAYS");
  if (configured !== null && configured > 0) return configured;
  return 14;
}

export function trialEndsAtFromNow(now = new Date(), days = signupTrialDays()) {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}
