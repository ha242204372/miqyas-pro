import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "bcryptjs", "docx", "fflate", "pdf-parse", "pdfjs-dist"],
  experimental: {
    // Middleware otherwise truncates bodies over 10 MB, before the import route can reject them.
    middlewareClientMaxBodySize: "210mb",
  },
};

export default nextConfig;
