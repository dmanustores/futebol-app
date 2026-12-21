import { NextResponse } from "next/server";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { exigirPermissaoAcao } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  obterUsuarioMp,
  trocarCodigoPorTokenMp,
  verificarEstadoOAuthMp,
} from "@/src/server/mercadopago";

/**
 * GET /api/mercadopago/oauth/callback
 * Recebe o retorno OAuth do Mercado Pago, valida o estado assinado e salva os tokens do grupo.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const erroMp = url.searchParams.get("error");
  const baseUrl = getEnv().APP_URL.replace(/\/+$/, "");

  if (erroMp || !code || !state) {
    return NextResponse.redirect(
      `${baseUrl}/gestao/configuracoes?secao=financeiro&mp=erro`,
    );
  }

  const estado = verificarEstadoOAuthMp(state);
  if (!estado) {
    return NextResponse.redirect(
      `${baseUrl}/gestao/configuracoes?secao=financeiro&mp=estado_invalido`,
    );
  }

  const auth = await exigirPermissaoAcao(estado.grupoId, "cfg.grupo");
  if (!auth.ok || auth.dados.usuario.id !== estado.usuarioId) {
    return NextResponse.redirect(
      `${baseUrl}/gestao/configuracoes?grupoId=${estado.grupoId}&secao=financeiro&mp=sem_permissao`,
    );
  }

  try {
    const token = await trocarCodigoPorTokenMp(code);
    const usuarioMp = await obterUsuarioMp(token.access_token);
    const mpUserId = usuarioMp.id || (token.user_id ? String(token.user_id) : "");

    if (!mpUserId) {
      return NextResponse.redirect(
        `${baseUrl}/gestao/configuracoes?grupoId=${estado.grupoId}&secao=financeiro&mp=erro`,
      );
    }

    const agoraIso = new Date().toISOString();
    const expiresAt =
      typeof token.expires_in === "number"
        ? new Date(Date.now() + token.expires_in * 1000).toISOString()
        : null;

    const { error: erroUpsert } = await getDb()
      .from("grupos_mercadopago")
      .upsert(
        {
          grupo_id: estado.grupoId,
          mp_user_id: mpUserId,
          mp_email: usuarioMp.email,
          mp_nickname: usuarioMp.nickname,
          access_token: token.access_token,
          refresh_token: token.refresh_token ?? null,
          token_type: token.token_type ?? null,
          scope: token.scope ?? null,
          expires_at: expiresAt,
          conectado_por: auth.dados.usuario.id,
          conectado_em: agoraIso,
          atualizado_em: agoraIso,
        },
        { onConflict: "grupo_id" },
      );

    if (erroUpsert) {
      return NextResponse.redirect(
        `${baseUrl}/gestao/configuracoes?grupoId=${estado.grupoId}&secao=financeiro&mp=erro`,
      );
    }

    await registrarLog({
      grupoId: estado.grupoId,
      usuarioId: auth.dados.usuario.id,
      acao: "mercadopago.conectado",
      entidade: "grupos_mercadopago",
      entidadeId: estado.grupoId,
      depois: {
        mp_user_id: mpUserId,
        mp_nickname: usuarioMp.nickname,
      },
    });

    return NextResponse.redirect(
      `${baseUrl}/gestao/configuracoes?grupoId=${estado.grupoId}&secao=financeiro&mp=conectado`,
    );
  } catch {
    return NextResponse.redirect(
      `${baseUrl}/gestao/configuracoes?grupoId=${estado.grupoId}&secao=financeiro&mp=erro`,
    );
  }
}
