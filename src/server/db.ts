import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/src/server/env";

let cliente: SupabaseClient | null = null;

/**
 * Cliente Supabase com a chave de serviço (service_role).
 * Uso exclusivo no servidor: ignora RLS, nunca expor ao navegador.
 */
export function getDb(): SupabaseClient {
  if (cliente) return cliente;

  const env = getEnv();
  cliente = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return cliente;
}
