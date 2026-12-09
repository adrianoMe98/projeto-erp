import type { NextConfig } from "next";

const config: NextConfig = {
  output: process.env.ERP_NEXT_STANDALONE === "1" ? "standalone" : undefined,
  distDir:
    process.env.ERP_NEXT_VALIDATION === "1" ? ".next-validation" : ".next",
  poweredByHeader: false,
  allowedDevOrigins: [
    "127.0.0.1",
    ...(process.env.ERP_DEV_ORIGINS ?? "")
      .split(",")
      .map((host) => host.trim())
      .filter((host) => /^[a-z0-9][a-z0-9.-]*$/i.test(host)),
  ],
  // Usa a API do compilador fixado no lockfile, com verificação de tipos ativa.
  experimental: {
    useTypeScriptCli: false,
    // Reserva espaço para os campos multipart ao receber um PDF de 10 MiB.
    proxyClientMaxBodySize: "11mb",
    serverActions: { bodySizeLimit: "11mb" },
  },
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
