import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pg", "bcryptjs", "docx", "fflate", "pdf-parse", "pdfjs-dist"],
};

export default nextConfig;
