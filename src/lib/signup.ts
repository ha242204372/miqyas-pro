import { eq } from "drizzle-orm";
import { db } from "@/db";
import { institutes, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { trialEndsAtFromNow } from "@/lib/pilot-pricing";

export const SIGNUP_GENERIC_ERROR = "Could not create this academy. Check the details and try again.";
export const SIGNUP_LOCKED_ERROR = "Too many sign-up attempts. Try again later.";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type SignupInput = {
  academyName?: string;
  adminFullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  city?: string;
  phone?: string;
};

export type SignupValidation =
  | { ok: true; academyName: string; adminFullName: string; email: string; password: string; city: string; phone: string | null }
  | { ok: false; error: string };

function clip(value: string | undefined, max: number) {
  return (value ?? "").trim().slice(0, max);
}

export function validateSignup(input: SignupInput): SignupValidation {
  const academyName = clip(input.academyName, 120);
  const adminFullName = clip(input.adminFullName, 120);
  const email = clip(input.email, 160).toLowerCase();
  const password = input.password ?? "";
  const confirmPassword = input.confirmPassword ?? "";
  const city = clip(input.city, 80);
  const phoneRaw = clip(input.phone, 40);

  if (academyName.length < 2) return { ok: false, error: "Enter the academy name." };
  if (adminFullName.length < 2) return { ok: false, error: "Enter the admin full name." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter a valid email address." };
  if (password.length < 8) return { ok: false, error: "Use a password of at least 8 characters." };
  if (password.length > 128) return { ok: false, error: "Use a shorter password." };
  if (password !== confirmPassword) return { ok: false, error: "Passwords do not match." };
  if (phoneRaw && !/^[0-9+\-\s()]{6,40}$/.test(phoneRaw)) {
    return { ok: false, error: "Enter a valid phone number, or leave it blank." };
  }

  return {
    ok: true,
    academyName,
    adminFullName,
    email,
    password,
    city,
    phone: phoneRaw || null,
  };
}

export async function emailTaken(email: string) {
  const row = (await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1))[0];
  return Boolean(row);
}

export async function createAcademyAccount(input: {
  academyName: string;
  adminFullName: string;
  email: string;
  password: string;
  city: string;
  phone: string | null;
}) {
  const now = new Date();
  const trialEndsAt = trialEndsAtFromNow(now);
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const institute = (
      await tx
        .insert(institutes)
        .values({
          name: input.academyName,
          city: input.city,
          country: "Pakistan",
          phone: input.phone,
          subscriptionPlan: "academy_pilot",
          subscriptionExpiresAt: trialEndsAt,
          plan: "academy_pilot",
          accountStatus: "trial",
          trialEndsAt,
        })
        .returning()
    )[0];
    if (!institute) throw new Error("Institute insert failed");

    const user = (
      await tx
        .insert(users)
        .values({
          instituteId: institute.id,
          fullName: input.adminFullName,
          email: input.email,
          passwordHash,
          role: "admin",
        })
        .returning()
    )[0];
    if (!user) throw new Error("User insert failed");

    // TODO: send email verification when an email service is available.
    // No verification mailer is configured at launch, so the admin is signed in immediately.

    return { institute, user };
  });
}
