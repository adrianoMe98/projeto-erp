import type { NextConfig } from "next";

const config: NextConfig = {
  distDir:
    process.env.ERP_NEXT_VALIDATION === "1" ? ".next-validation" : ".next",
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
  // Usa a API do compilador fixado no lockfile, com verificação de tipos ativa.
  experimental: { useTypeScriptCli: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;
