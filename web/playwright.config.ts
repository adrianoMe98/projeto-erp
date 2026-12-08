import { defineConfig } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("PLAYWRIGHT_PORT deve ser uma porta entre 1024 e 65535.");

export const baseURL = "http://127.0.0.1:" + port;
export const webServer = {
  command: "npm run dev -- --port " + port,
  url: baseURL,
  reuseExistingServer: false,
  timeout: 120000,
  env: { ERP_NEXT_VALIDATION: "1" },
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: "configuracao.spec.ts",
  use: {
    baseURL,
    browserName: "chromium",
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  webServer: {
    ...webServer,
    env: {
      ...webServer.env,
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
    },
  },
});
