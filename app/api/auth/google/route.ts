import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizarDestinoPosLogin } from "@/src/lib/redirect-seguro";
import {
  assinarPayloadOAuth,
  NOME_COOKIE_GOOGLE_STATE,
  obterConfigGoogleOAuth,
  type GoogleStatePayload,
} from "@/src/server/auth/google-oauth";

export async function GET(request: NextRequest) {
  const config = obterConfigGoogleOAuth(request.nextUrl.origin);
  if (!config) {
    return NextResponse.redirect(
      new URL("/login?erro=google_nao_configurado", request.nextUrl.origin),
    );
  }

  const nextDestino = sanitizarDestinoPosLogin(
    request.nextUrl.searchParams.get("next"),
  );
  const codigoConvite =
    request.nextUrl.searchParams.get("codigoConvite")?.trim() || undefined;

  const nonce = randomBytes(16).toString("hex");
  const statePayload: GoogleStatePayload = {
    nonce,
    next: nextDestino,
    ...(codigoConvite ? { codigoConvite } : {}),
    exp: Date.now() + 10 * 60 * 1000,
  };
  const state = assinarPayloadOAuth(statePayload);

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", config.clientId);
  authUrl.searchParams.set("redirect_uri", config.redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("prompt", "select_account");
  authUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(NOME_COOKIE_GOOGLE_STATE, nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  return response;
}
