import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PREFIXES = [
  "/login",
  "/pakistan",
  "/gcc",
  "/mock",
  "/e-sheet",
  "/ready-papers",
  "/practice",
  "/tools",
  "/api/auth",
  "/api/mock",
  "/api/public",
  "/_next",
  "/favicon",
  "/logo.svg",
  "/katex",
  "/official-pdfs",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.endsWith("/print")) {
    return NextResponse.next();
  }
  if (PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(p))) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get("miqyas_session")?.value);
  const allowDev =
    process.env.ALLOW_DEV_EXPLORATION === "true" || process.env.NODE_ENV !== "production";

  if (!hasSession && !allowDev && pathname !== "/login") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2|pdf)$).*)"],
};
