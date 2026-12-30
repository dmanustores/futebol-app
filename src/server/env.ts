import "server-only";
import { z } from "zod";

const envSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(16),
  AUTH_HMAC_SECRET: z.string().min(16).optional(),
  APP_URL: z.url(),
  FUSO: z.string().min(1).default("America/Sao_Paulo"),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  WHATSAPP_BOT_URL: z.url().optional(),
  WHATSAPP_BOT_SECRET: z.string().min(16).optional(),
  GEMINI_API_KEYS: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  MP_CLIENT_ID: z.string().optional(),
  MP_CLIENT_SECRET: z.string().optional(),
  MP_WEBHOOK_SECRET: z.string().optional(),
  MP_PLATFORM_ACCESS_TOKEN: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  OPENROUTER_API_KEY: z.string().optional(),
  ALERTA_ERRO_WEBHOOK_URL: z.url().optional(),
  ALERTA_ERRO_WHATSAPP_NUMERO: z.string().min(10).optional(),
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
    AUTH_HMAC_SECRET: process.env.AUTH_HMAC_SECRET?.trim() || undefined,
    APP_URL: process.env.APP_URL,
    FUSO: process.env.FUSO || undefined,
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || undefined,
    VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || undefined,
    WHATSAPP_BOT_URL: process.env.WHATSAPP_BOT_URL?.trim() || undefined,
    WHATSAPP_BOT_SECRET: process.env.WHATSAPP_BOT_SECRET?.trim() || undefined,
    GEMINI_API_KEYS: process.env.GEMINI_API_KEYS?.trim() || undefined,
    GOOGLE_API_KEY: process.env.GOOGLE_API_KEY?.trim() || undefined,
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID?.trim() || undefined,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET?.trim() || undefined,
    MP_CLIENT_ID: process.env.MP_CLIENT_ID?.trim() || undefined,
    MP_CLIENT_SECRET: process.env.MP_CLIENT_SECRET?.trim() || undefined,
    MP_WEBHOOK_SECRET: process.env.MP_WEBHOOK_SECRET?.trim() || undefined,
    MP_PLATFORM_ACCESS_TOKEN:
      process.env.MP_PLATFORM_ACCESS_TOKEN?.trim() || undefined,
    GROQ_API_KEY: process.env.GROQ_API_KEY?.trim() || undefined,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY?.trim() || undefined,
    ALERTA_ERRO_WEBHOOK_URL:
      process.env.ALERTA_ERRO_WEBHOOK_URL?.trim() || undefined,
    ALERTA_ERRO_WHATSAPP_NUMERO:
      process.env.ALERTA_ERRO_WHATSAPP_NUMERO?.trim() || undefined,
  });

  if (!resultado.success) {
    const campos = resultado.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Variáveis de ambiente inválidas ou ausentes: ${campos}`);
  }

  cache = resultado.data;
  return cache;
}
