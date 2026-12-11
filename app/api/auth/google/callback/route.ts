import { NextResponse, type NextRequest } from "next/server";
import { sanitizarDestinoPosLogin } from "@/src/lib/redirect-seguro";
import { getDb } from "@/src/server/db";
import { criarSessao } from "@/src/server/auth/sessao";
import {
  assinarPayloadOAuth,
  NOME_COOKIE_GOOGLE_PENDENTE,
  NOME_COOKIE_GOOGLE_STATE,
  obterConfigGoogleOAuth,
  trocarCodigoPorUsuarioGoogle,
  verificarPayloadOAuth,
  type GooglePendentePayload,
  type GoogleStatePayload,
} from "@/src/server/auth/google-oauth";

function redirecionarErro(origin: string, codigo: string) {
  const url = new URL("/login", origin);
  url.searchParams.set("erro", codigo);
  const res = NextResponse.redirect(url);
  res.cookies.delete(NOME_COOKIE_GOOGLE_STATE);
  return res;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const erroOAuth = request.nextUrl.searchParams.get("error");
  if (erroOAuth) {
    return redirecionarErro(
      origin,
      erroOAuth === "access_denied" ? "google_cancelado" : "google_falha",
    );
  }

  const config = obterConfigGoogleOAuth(origin);
  if (!config) {
    return redirecionarErro(origin, "google_nao_configurado");
  }

  const code = request.nextUrl.searchParams.get("code");
  const stateToken = request.nextUrl.searchParams.get("state") ?? undefined;
  const nonceCookie = request.cookies.get(NOME_COOKIE_GOOGLE_STATE)?.value;

  const statePayload = verificarPayloadOAuth<GoogleStatePayload>(stateToken);
  if (!code || !statePayload || !nonceCookie || statePayload.nonce !== nonceCookie) {
    return redirecionarErro(origin, "google_state_invalido");
  }

  const usuarioGoogle = await trocarCodigoPorUsuarioGoogle(code, config);
  if (!usuarioGoogle) {
    return redirecionarErro(origin, "google_falha");
  }

  const db = getDb();

  // 1. Procura usuário já vinculado pelo google_id
  const { data: usuarioInicial, error } = await db
    .from("usuarios")
    .select("id, status, senha_temporaria, google_id, email")
    .eq("google_id", usuarioGoogle.googleId)
    .maybeSingle();

  let usuario = usuarioInicial;

  if (error) {
    return redirecionarErro(origin, "falha_banco");
  }

  // 2. Fallback seguro: se não achou por google_id e o e-mail do Google é verificado,
  // tenta localizar conta única com esse e-mail já cadastrado.
  if (!usuario && usuarioGoogle.emailVerificado && usuarioGoogle.email) {
    const { data: porEmail, error: erroEmail } = await db
      .from("usuarios")
      .select("id, status, senha_temporaria, google_id, email")
      .ilike("email", usuarioGoogle.email)
      .limit(2);

    if (erroEmail) {
      return redirecionarErro(origin, "falha_banco");
    }

    if (porEmail && porEmail.length === 1 && !porEmail[0].google_id) {
      usuario = porEmail[0];
      await db
        .from("usuarios")
        .update({ google_id: usuarioGoogle.googleId })
        .eq("id", usuario.id);
    }
  }

  // 3. Usuário já encontrado -> cria sessão e entra direto
  if (usuario) {
    if (usuario.status !== "ativo") {
      return redirecionarErro(origin, "conta_bloqueada");
    }

    if (!usuario.email && usuarioGoogle.email) {
      await db
        .from("usuarios")
        .update({ email: usuarioGoogle.email })
        .eq("id", usuario.id);
    }

    await criarSessao(usuario.id);

    const destino = usuario.senha_temporaria
      ? "/trocar-senha"
      : sanitizarDestinoPosLogin(statePayload.next);

    const res = NextResponse.redirect(new URL(destino, origin));
    res.cookies.delete(NOME_COOKIE_GOOGLE_STATE);
    res.cookies.delete(NOME_COOKIE_GOOGLE_PENDENTE);
    return res;
  }

  // 4. Primeiro acesso com Google -> exige informar o WhatsApp (e vincular/cadastrar)
  const pendentePayload: GooglePendentePayload = {
    googleId: usuarioGoogle.googleId,
    email: usuarioGoogle.email,
    nome: usuarioGoogle.nome,
    next: sanitizarDestinoPosLogin(statePayload.next),
    ...(statePayload.codigoConvite
      ? { codigoConvite: statePayload.codigoConvite }
      : {}),
    exp: Date.now() + 15 * 60 * 1000,
  };

  const urlOnboarding = new URL("/login", origin);
  urlOnboarding.searchParams.set("google_pendente", "1");

  const res = NextResponse.redirect(urlOnboarding);
  res.cookies.delete(NOME_COOKIE_GOOGLE_STATE);
  res.cookies.set(
    NOME_COOKIE_GOOGLE_PENDENTE,
    assinarPayloadOAuth(pendentePayload),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 15 * 60,
    },
  );
  return res;
}
