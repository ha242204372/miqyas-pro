import { eq } from "drizzle-orm";
import { db } from "@/db";
import { institutes } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { loadPilotPricing, planById, type PilotPlanId } from "@/lib/pilot-pricing";
import { canSubmitUpgrade, isPlatformAdmin } from "@/lib/roles";

export type AccountStatus = "trial" | "payment_pending" | "active";

export function normalizeStatus(value: string | null | undefined): AccountStatus {
  if (value === "payment_pending" || value === "active") return value;
  return "trial";
}

export function daysLeft(until: Date | null | undefined) {
  if (!until) return null;
  return Math.max(0, Math.ceil((until.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
}

export function statusLabel(status: AccountStatus, trialDaysLeft: number | null) {
  if (status === "trial") {
    return trialDaysLeft === null ? "Trial" : `Trial · ${trialDaysLeft} day${trialDaysLeft === 1 ? "" : "s"} left`;
  }
  if (status === "payment_pending") return "Payment pending";
  return "Active";
}

export async function loadInstituteAccount(instituteId: string) {
  const row = (await db.select().from(institutes).where(eq(institutes.id, instituteId)).limit(1))[0];
  if (!row) return null;
  const pricing = loadPilotPricing();
  const status = normalizeStatus(row.accountStatus);
  const trialEndsAt = row.trialEndsAt ?? row.subscriptionExpiresAt;
  return {
    instituteId: row.id,
    name: row.name,
    plan: row.plan ?? row.subscriptionPlan,
    status,
    trialEndsAt: trialEndsAt?.toISOString() ?? null,
    daysLeft: status === "trial" ? daysLeft(trialEndsAt) : null,
    paymentSubmittedAt: row.paymentSubmittedAt?.toISOString() ?? null,
    paymentReference: row.paymentReference,
    paymentAmount: row.paymentAmount,
    activatedAt: row.activatedAt?.toISOString() ?? null,
    renewsAt: row.renewsAt?.toISOString() ?? null,
    pricing,
  };
}

export async function submitUpgrade(user: SessionUser, input: { planId: string; paymentReference: string; amount: string }) {
  if (!canSubmitUpgrade(user.role)) {
    return { error: "Only the academy admin can upgrade.", status: 403 as const };
  }
  const plan = planById(input.planId);
  if (!plan) return { error: "Choose a pilot plan.", status: 400 as const };
  const reference = input.paymentReference.trim();
  const amount = input.amount.trim();
  if (!reference) return { error: "Enter the payment reference or transaction ID.", status: 400 as const };
  if (!amount || !Number.isFinite(Number(amount)) || Number(amount) < 0) {
    return { error: "Enter the amount paid.", status: 400 as const };
  }
  const current = await loadInstituteAccount(user.instituteId);
  if (!current) return { error: "Institute not found.", status: 404 as const };
  if (current.status === "active") return { error: "This academy is already Active.", status: 409 as const };

  const now = new Date();
  await db
    .update(institutes)
    .set({
      plan: plan.id,
      subscriptionPlan: plan.id,
      accountStatus: "payment_pending",
      paymentSubmittedAt: now,
      paymentReference: reference,
      paymentAmount: amount,
    })
    .where(eq(institutes.id, user.instituteId));

  return { account: await loadInstituteAccount(user.instituteId) };
}

export async function confirmPayment(user: SessionUser, instituteId: string) {
  if (!isPlatformAdmin(user.role)) {
    return { error: "Only a platform admin can confirm payment.", status: 403 as const };
  }
  const current = await loadInstituteAccount(instituteId);
  if (!current) return { error: "Not found.", status: 404 as const };
  if (current.status !== "payment_pending") {
    return { error: "This academy is not waiting for payment confirmation.", status: 409 as const };
  }
  const now = new Date();
  const pricing = loadPilotPricing();
  const yearly = current.plan === "academy_pilot_yearly";
  const renewsAt = new Date(now);
  if (yearly) renewsAt.setFullYear(renewsAt.getFullYear() + 1);
  else renewsAt.setMonth(renewsAt.getMonth() + 1);

  await db
    .update(institutes)
    .set({
      accountStatus: "active",
      activatedAt: now,
      renewsAt: pricing.renewal ? renewsAt : null,
    })
    .where(eq(institutes.id, instituteId));

  return { account: await loadInstituteAccount(instituteId) };
}

export async function listPendingPayments(user: SessionUser) {
  if (!isPlatformAdmin(user.role)) {
    return { error: "Only a platform admin can confirm payment.", status: 403 as const };
  }
  const rows = await db.select().from(institutes);
  return {
    institutes: rows
      .filter((row) => normalizeStatus(row.accountStatus) === "payment_pending")
      .map((row) => ({
        id: row.id,
        name: row.name,
        city: row.city,
        plan: row.plan ?? row.subscriptionPlan,
        paymentReference: row.paymentReference,
        paymentAmount: row.paymentAmount,
        paymentSubmittedAt: row.paymentSubmittedAt?.toISOString() ?? null,
      })),
  };
}

export function trialLimitNotice(user: SessionUser, kind: "papers" | "import" | "download") {
  const pricing = loadPilotPricing();
  if (normalizeStatus(user.accountStatus) !== "trial") return null;
  if (kind === "papers" && pricing.limits.paperLimit !== null) {
    return `Trial paper limit: ${pricing.limits.paperLimit}.`;
  }
  if (kind === "import" && pricing.limits.importAllowed === false) {
    return user.role === "teacher"
      ? "Ask your academy admin to upgrade to import questions."
      : "Upgrade to import questions during the trial.";
  }
  if (kind === "download" && pricing.limits.downloadAfterTrial === false) {
    return user.role === "teacher"
      ? "Ask your academy admin to upgrade to download this paper."
      : "Upgrade to download this paper.";
  }
  return null;
}

export type { PilotPlanId };
