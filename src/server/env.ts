import "server-only";
import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  APP_URL: z.url(),
  FUSO: z.string().min(1).default("America/Sao_Paulo"),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  EVOLUTION_API_URL: z.url().optional(),
  EVOLUTION_API_KEY: z.string().min(1).optional(),
  EVOLUTION_INSTANCE: z.string().min(1).optional(),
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
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || undefined,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || undefined,
    EVOLUTION_API_URL: process.env.EVOLUTION_API_URL?.trim() || undefined,
    EVOLUTION_API_KEY: process.env.EVOLUTION_API_KEY?.trim() || undefined,
    EVOLUTION_INSTANCE: process.env.EVOLUTION_INSTANCE?.trim() || undefined,
  });

  if (!resultado.success) {
    const campos = resultado.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${campos}`);
  }

  cache = resultado.data;
  return cache;
}
