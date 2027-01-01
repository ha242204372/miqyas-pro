import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SMART_IMPORT_MAX_REQUEST_BYTES, SMART_IMPORT_TOO_LARGE } from "@/lib/smart-import/limits";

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
  "/upgrade",
  "/reports",
  "/platform",
];

const PUBLIC_PREFIXES = [
  "/login",
  "/signup",
  "/pricing",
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
  "/api/pricing",
  "/api/coverage",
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
  if (request.method === "POST" && pathname === "/api/smart-import/jobs") {
    const declared = Number(request.headers.get("content-length") ?? "");
    if (Number.isFinite(declared) && declared > SMART_IMPORT_MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: SMART_IMPORT_TOO_LARGE }, { status: 413 });
    }
  }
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
