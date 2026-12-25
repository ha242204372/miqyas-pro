import type { MetadataRoute } from "next";
import { siteUrl } from "@/components/ReadyJsonLd";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/ready-papers", "/pakistan", "/e-sheet", "/practice", "/tools"],
      disallow: ["/builder", "/bank", "/papers", "/settings", "/api/papers"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
