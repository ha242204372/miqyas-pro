import { NextResponse } from "next/server";
import { getSessionUser, type SessionUser } from "./auth";
import { canImportQuestions } from "./import-roles";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function error(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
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
