import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/config";
import type { Database } from "@/lib/database.types";

export function clienteDeUpload() {
  const config = supabaseConfig();
  const key = process.env.ERP_CONTRATOS_UPLOAD_KEY?.trim();
  if (!config || !key || key === config.key) return null;
  return createClient<Database>(config.url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
