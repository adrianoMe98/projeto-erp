import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@/lib/config";
import type { Database } from "@/lib/database.types";

export function clienteAuth(key?: string) {
  const config = supabaseConfig();
  if (!config) return null;
  return createClient<Database>(config.url, key ?? config.key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function destinoParaSenha() {
  const config = supabaseConfig();
  if (!config) return null;
  const origem =
    process.env.ERP_ORIGEM_PUBLICA?.trim() ||
    (config.local ? "http://127.0.0.1:3001" : "");
  try {
    const url = new URL(origem);
    if (
      url.username ||
      url.password ||
      (url.protocol !== "https:" && !(config.local && url.protocol === "http:"))
    )
      return null;
    return new URL("/login/redefinir", url).href;
  } catch {
    return null;
  }
}
