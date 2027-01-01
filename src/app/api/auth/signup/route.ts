import { createSession, getSessionUser } from "@/lib/auth";
import { error, json, readJson } from "@/lib/http";
import { clientIp, loginLock, recordLoginFailure } from "@/lib/login-limit";
import {
  createAcademyAccount,
  emailTaken,
  SIGNUP_GENERIC_ERROR,
  SIGNUP_LOCKED_ERROR,
  validateSignup,
  type SignupInput,
} from "@/lib/signup";

function lockedResponse(lock: { lockedUntil: string; retryAfter: number }) {
  return new Response(
    JSON.stringify({
      error: SIGNUP_LOCKED_ERROR,
      retryAfter: lock.retryAfter,
      lockedUntil: lock.lockedUntil,
    }),
    {
      status: 429,
      headers: {
        "content-type": "application/json",
        "retry-after": String(lock.retryAfter),
      },
    },
  );
}

export async function POST(request: Request) {
  const signedIn = await getSessionUser();
  if (signedIn) return error("Sign out before creating a new academy.", 409);

  const parsed = await readJson<SignupInput>(request);
  if (parsed.response) return parsed.response;

  const ip = clientIp(request);
  const emailHint = parsed.data.email?.trim().toLowerCase() || "signup";
  const existingLock = await loginLock(emailHint, ip);
  if (existingLock) return lockedResponse(existingLock);

  const valid = validateSignup(parsed.data);
  if (!valid.ok) {
    await recordLoginFailure(emailHint, ip);
    const lock = await loginLock(emailHint, ip);
    if (lock) return lockedResponse(lock);
    return error(valid.error);
  }

  if (await emailTaken(valid.email)) {
    await recordLoginFailure(valid.email, ip);
    const lock = await loginLock(valid.email, ip);
    if (lock) return lockedResponse(lock);
    return error(SIGNUP_GENERIC_ERROR, 409);
  }

  try {
    const created = await createAcademyAccount(valid);
    await createSession(created.user.id);
    return json({
      ok: true,
      next: "/dashboard",
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        role: created.user.role,
      },
      academy: {
        id: created.institute.id,
        name: created.institute.name,
        accountStatus: created.institute.accountStatus,
        trialEndsAt: created.institute.trialEndsAt?.toISOString() ?? null,
      },
    });
  } catch {
    await recordLoginFailure(valid.email, ip);
    return error(SIGNUP_GENERIC_ERROR, 409);
  }
}
