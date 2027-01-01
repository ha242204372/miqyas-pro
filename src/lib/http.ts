import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "./auth";
import { canImportQuestions } from "./import-roles";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID_RE.test(value);
}

/** Invalid uuid path params must not reach Postgres, which turns them into a 500. */
export function rejectBadUuid(...values: string[]) {
  return values.some((value) => !isUuid(value)) ? error("Not found.", 404) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson<T = any>(
  request: Request,
  options?: { allowEmpty?: boolean },
): Promise<{ data: T; response?: undefined } | { data?: undefined; response: NextResponse }> {
  try {
    const text = await request.text();
    if (!text.trim()) {
      if (options?.allowEmpty) return { data: {} as T };
      return { response: error("Invalid JSON body") };
    }
    const data = JSON.parse(text) as T;
    if (data === null || typeof data !== "object") {
      return { response: error("Invalid JSON body") };
    }
    return { data };
  } catch {
    return { response: error("Invalid JSON body") };
  }
}

export async function withUser(): Promise<
  { user: SessionUser; response?: undefined } | { user?: undefined; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) return { response: error("Please sign in", 401) };
  return { user };
}

export async function withImporter(): Promise<
  { user: SessionUser; response?: undefined } | { user?: undefined; response: NextResponse }
> {
  const auth = await withUser();
  if (auth.response) return auth;
  if (!canImportQuestions(auth.user.role)) {
    return { response: error("Only staff can import questions.", 403) };
  }
  return auth;
}
