import { createHash, randomBytes } from "node:crypto";
import { and, eq, or, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { db } from "@/db";
import { freePaperUsage } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  canSkipFreeQuota,
  freePapersPerDay,
  isPaidPlan,
  quotaDecision,
  utcDayKey,
} from "@/lib/plans";

export const ANON_COOKIE = "miqyas_anon";

export function hashIp(ip: string, secret = process.env.SESSION_SECRET ?? "miqyas-free-quota") {
  return createHash("sha256").update(`${secret}:${ip}`).digest("hex");
}

export function paperQuotaKey(questionIds: string[], title?: string | null) {
  const ids = [...new Set(questionIds.filter(Boolean))].sort();
  return createHash("sha256").update(`${title ?? ""}|${ids.join(",")}`).digest("hex").slice(0, 32);
}

export function clientIpFromHeaders(headerStore: Headers) {
  const forwarded = headerStore.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headerStore.get("x-real-ip")?.trim() || "0.0.0.0";
}

async function ensureAnonId() {
  const store = await cookies();
  const existing = store.get(ANON_COOKIE)?.value?.trim();
  if (existing && /^[a-f0-9]{16,64}$/i.test(existing)) return existing;
  const anonId = randomBytes(16).toString("hex");
  store.set(ANON_COOKIE, anonId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return anonId;
}

async function usageCounts(anonId: string, ipHash: string, day: string, paperKey?: string) {
  const rows = await db
    .select({
      paperKey: freePaperUsage.paperKey,
      anonId: freePaperUsage.anonId,
      ipHash: freePaperUsage.ipHash,
    })
    .from(freePaperUsage)
    .where(
      and(
        eq(freePaperUsage.usageDay, day),
        or(eq(freePaperUsage.anonId, anonId), eq(freePaperUsage.ipHash, ipHash)),
      ),
    );
  const keys = new Set(rows.map((row) => row.paperKey));
  return {
    used: keys.size,
    paperAlreadyCounted: paperKey ? keys.has(paperKey) : false,
  };
}

export async function readFreeQuotaStatus() {
  const user = await getSessionUser();
  const paidPlan = Boolean(user && isPaidPlan(user.subscriptionPlan));
  if (canSkipFreeQuota({ signedIn: Boolean(user), paidPlan })) {
    return { signedIn: true, paidPlan: true, remaining: null as number | null, limit: freePapersPerDay(), watermark: false };
  }
  const anonId = await ensureAnonId();
  const ipHash = hashIp(clientIpFromHeaders(await headers()));
  const { used } = await usageCounts(anonId, ipHash, utcDayKey());
  const limit = freePapersPerDay();
  return {
    signedIn: Boolean(user),
    paidPlan,
    remaining: Math.max(0, limit - used),
    limit,
    watermark: true,
    used,
  };
}

export async function consumeFreePaperQuota(paperKey: string) {
  const user = await getSessionUser();
  const paidPlan = Boolean(user && isPaidPlan(user.subscriptionPlan));
  const signedIn = Boolean(user);
  if (canSkipFreeQuota({ signedIn, paidPlan })) {
    return { allowed: true as const, remaining: null as number | null, watermark: false, signedIn, paidPlan };
  }
  const anonId = await ensureAnonId();
  const ipHash = hashIp(clientIpFromHeaders(await headers()));
  const day = utcDayKey();
  const usage = await usageCounts(anonId, ipHash, day, paperKey);
  const decision = quotaDecision({
    signedIn,
    paidPlan,
    used: usage.used,
    paperAlreadyCounted: usage.paperAlreadyCounted,
  });
  if (!decision.allowed) {
    return { allowed: false as const, remaining: 0, watermark: true, signedIn, paidPlan, error: "Free paper limit reached for today. Sign in to save papers, or try again tomorrow." as const };
  }
  if (decision.consume) {
    await db.insert(freePaperUsage).values({ anonId, ipHash, usageDay: day, paperKey }).onConflictDoNothing();
  }
  return { allowed: true as const, remaining: decision.remaining, watermark: decision.watermark, signedIn, paidPlan };
}

export async function countFreePapersToday(anonId: string, ipHash: string, day = utcDayKey()) {
  const result = await db
    .select({ count: sql<number>`count(distinct ${freePaperUsage.paperKey})::int` })
    .from(freePaperUsage)
    .where(
      and(
        eq(freePaperUsage.usageDay, day),
        or(eq(freePaperUsage.anonId, anonId), eq(freePaperUsage.ipHash, ipHash)),
      ),
    );
  return result[0]?.count ?? 0;
}
