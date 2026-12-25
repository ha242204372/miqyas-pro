export function ReadyJsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}

export function siteUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
}
