import { defineConfig } from "@playwright/test";
import base, { baseURL, webServer } from "./playwright.config";
export default defineConfig({
  ...base,
  testMatch: "supabase.spec.ts",
  workers: 1,
  webServer: {
    ...webServer,
    url: baseURL + "/login",
    env: {
      ...webServer.env,
      SUPABASE_TEST_SERVICE_KEY: "",
      SUPABASE_TEST_PIX_TOKEN: "",
      ERP_TELEGRAM_ATIVO: "0",
      ERP_PIX_CHAVE_RECEBIMENTO: "pix+teste@example.test",
      ERP_PIX_WEBHOOK_TOKEN: process.env.SUPABASE_TEST_PIX_TOKEN ?? "",
      ERP_PIX_WEBHOOK_SERVICE_KEY: process.env.SUPABASE_TEST_SERVICE_KEY ?? "",
      ERP_ORIGEM_PUBLICA: baseURL,
      ERP_AUTH_ADMIN_KEY: process.env.SUPABASE_TEST_SERVICE_KEY ?? "",
      ERP_CONTRATOS_UPLOAD_KEY: process.env.SUPABASE_TEST_SERVICE_KEY ?? "",
    },
  },
});
