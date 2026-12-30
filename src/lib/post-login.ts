export function postLoginPath(next: string | null | undefined) {
  if (!next || next === "/" || next === "/login" || next.startsWith("/login?")) {
    return "/dashboard";
  }
  if (next.startsWith("/") && !next.startsWith("//")) {
    return next;
  }
  return "/dashboard";
}
