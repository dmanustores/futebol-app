import "server-only";
import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  APP_URL: z.url(),
  FUSO: z.string().min(1).default("America/Sao_Paulo"),
});

export type Env = z.infer<typeof envSchema>;

let cache: Env | null = null;

/**
 * Valida as variáveis de ambiente somente quando chamada (em tempo de requisição),
 * para que `npm run build` funcione sem as variáveis definidas.
 */
export function getEnv(): Env {
  if (cache) return cache;

  const resultado = envSchema.safeParse({
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    CRON_SECRET: process.env.CRON_SECRET,
    APP_URL: process.env.APP_URL,
    FUSO: process.env.FUSO || undefined,
  });

  if (!resultado.success) {
    const campos = resultado.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${campos}`);
  }

  cache = resultado.data;
  return cache;
}
