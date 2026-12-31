import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PAGES = [
  "/text-to-paper",
  "/bank",
  "/ingest",
  "/import",
  "/syllabi",
  "/papers",
  "/questions",
  "/school",
  "/settings",
  "/mock",
  "/dashboard",
];

const PUBLIC_PREFIXES = [
  "/login",
  "/pakistan",
  "/gcc",
  "/demo",
  "/guides",
  "/mock/",
  "/e-sheet",
  "/builder",
  "/ready-papers",
  "/practice",
  "/tools",
  "/resources",
  "/syllabus-planner",
  "/date-sheet",
  "/revision-planner",
  "/certificates",
  "/academic",
  "/api/academic",
  "/api/catalog",
  "/api/auth",
  "/api/mock",
  "/api/public",
  "/api/builder",
  "/api/questions",
  "/api/syllabi",
  "/_next",
  "/favicon",
  "/logo.svg",
  "/katex",
  "/official-pdfs",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/" || pathname.endsWith("/print")) {
    return NextResponse.next();
  }
  const isPublicMock = pathname.startsWith("/mock/");
  if (
    isPublicMock ||
    PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  const hasSession = Boolean(request.cookies.get("miqyas_session")?.value);

  if (!hasSession && pathname !== "/login") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Please sign in" }, { status: 401 });
    }
    const protectedPage = PROTECTED_PAGES.some(
      (page) => pathname === page || pathname.startsWith(`${page}/`),
    );
    if (protectedPage) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2|pdf)$).*)"],
};
