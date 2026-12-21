import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/src/server/env";

export const NOME_COOKIE_GOOGLE_STATE = "futebol_google_state";
export const NOME_COOKIE_GOOGLE_PENDENTE = "futebol_google_pendente";

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export interface GoogleStatePayload {
  nonce: string;
  next: string;
  codigoConvite?: string;
  exp: number;
}

export interface GooglePendentePayload {
  googleId: string;
  email: string;
  nome: string;
  next: string;
  codigoConvite?: string;
  exp: number;
}

export interface UsuarioGoogleInfo {
  googleId: string;
  email: string;
  emailVerificado: boolean;
  nome: string;
}

export function obterConfigGoogleOAuth(
  requestOrigin?: string,
): GoogleOAuthConfig | null {
  const env = getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return null;
  }

  let baseUrl = env.APP_URL.replace(/\/+$/, "");
  if (requestOrigin && requestOrigin.startsWith("http")) {
    try {
      const parsedOrigin = new URL(requestOrigin);
      const parsedApp = new URL(env.APP_URL);
      // Em desenvolvimento local, respeita a origem da requisição (ex.: localhost:3000)
      if (
        parsedOrigin.hostname === "localhost" ||
        parsedOrigin.hostname === "127.0.0.1" ||
        parsedOrigin.origin === parsedApp.origin
      ) {
        baseUrl = parsedOrigin.origin;
      }
    } catch {
      // mantém APP_URL
    }
  }

  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: `${baseUrl}/api/auth/google/callback`,
  };
}

function obterChaveHmac(): Buffer {
  const env = getEnv();
  return createHmac("sha256", env.AUTH_HMAC_SECRET ?? env.CRON_SECRET)
    .update("peneira-fc-google-oauth-v1")
    .digest();
}

export function assinarPayloadOAuth<T extends object>(payload: T): string {
  const json = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", obterChaveHmac())
    .update(json)
    .digest("base64url");
  return `${json}.${sig}`;
}

export function verificarPayloadOAuth<T extends { exp: number }>(
  token: string | undefined,
): T | null {
  if (!token) return null;
  const partes = token.split(".");
  if (partes.length !== 2) return null;

  const [json, sigRecebida] = partes;
  if (!json || !sigRecebida) return null;

  const sigEsperada = createHmac("sha256", obterChaveHmac())
    .update(json)
    .digest("base64url");

  const bufRecebida = Buffer.from(sigRecebida, "utf8");
  const bufEsperada = Buffer.from(sigEsperada, "utf8");
  if (
    bufRecebida.length !== bufEsperada.length ||
    !timingSafeEqual(bufRecebida, bufEsperada)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(json, "base64url").toString("utf8"),
    ) as T;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function trocarCodigoPorUsuarioGoogle(
  code: string,
  config: GoogleOAuthConfig,
): Promise<UsuarioGoogleInfo | null> {
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
    cache: "no-store",
  });

  if (!tokenRes.ok) {
    return null;
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    return null;
  }

  const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
    cache: "no-store",
  });

  if (!userRes.ok) {
    return null;
  }

  const userData = (await userRes.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };

  if (!userData.sub || !userData.email) {
    return null;
  }

  return {
    googleId: userData.sub,
    email: userData.email.trim().toLowerCase(),
    emailVerificado: Boolean(userData.email_verified),
    nome: (userData.name ?? userData.email.split("@")[0] ?? "Jogador").trim(),
  };
}
