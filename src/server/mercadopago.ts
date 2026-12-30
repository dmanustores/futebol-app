import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import {
  extrairValoresReaisPagamentoMp,
  pagamentoMpCorrespondeACobranca,
  ratearValorEmPartes,
} from "@/src/domain/mercadopago";
import {
  derivarChaveHmacMp,
  verificarAssinaturaWebhookMp,
} from "@/src/lib/mercadopago-assinatura";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { registrarLog } from "@/src/server/logs";

interface EstadoOAuthMp {
  grupoId: string;
  usuarioId: string;
  exp: number;
}

export function mercadopagoEstaConfigurado(): boolean {
  const env = getEnv();
  return Boolean(env.MP_CLIENT_ID && env.MP_CLIENT_SECRET);
}

function obterChaveHmacMp(): Buffer {
  const env = getEnv();
  return derivarChaveHmacMp(env.AUTH_HMAC_SECRET || env.CRON_SECRET);
}

function obterRedirectUriMp(): string {
  const env = getEnv();
  const base = env.APP_URL.replace(/\/+$/, "");
  return `${base}/api/mercadopago/oauth/callback`;
}

export function assinarEstadoOAuthMp(grupoId: string, usuarioId: string): string {
  const payload: EstadoOAuthMp = {
    grupoId,
    usuarioId,
    exp: Date.now() + 15 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", obterChaveHmacMp())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verificarEstadoOAuthMp(state: string): EstadoOAuthMp | null {
  const partes = state.split(".");
  if (partes.length !== 2) return null;
  const [encoded, sig] = partes;
  if (!encoded || !sig) return null;

  const esperado = createHmac("sha256", obterChaveHmacMp())
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(esperado, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as EstadoOAuthMp;
    if (
      !parsed ||
      typeof parsed.grupoId !== "string" ||
      typeof parsed.usuarioId !== "string" ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function gerarUrlAutorizacaoMp(grupoId: string, usuarioId: string): string {
  const env = getEnv();
  if (!env.MP_CLIENT_ID) {
    throw new Error("MP_CLIENT_ID não configurado.");
  }
  const params = new URLSearchParams({
    client_id: env.MP_CLIENT_ID,
    response_type: "code",
    platform_id: "mp",
    state: assinarEstadoOAuthMp(grupoId, usuarioId),
    redirect_uri: obterRedirectUriMp(),
  });
  return `https://auth.mercadopago.com.br/authorization?${params.toString()}`;
}

export interface TokenMercadoPagoResponse {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  scope?: string;
  expires_in?: number;
  user_id?: number | string;
}

export async function trocarCodigoPorTokenMp(
  code: string,
): Promise<TokenMercadoPagoResponse> {
  const env = getEnv();
  if (!env.MP_CLIENT_ID || !env.MP_CLIENT_SECRET) {
    throw new Error("Credenciais do Mercado Pago não configuradas.");
  }

  const res = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      client_id: env.MP_CLIENT_ID,
      client_secret: env.MP_CLIENT_SECRET,
      grant_type: "authorization_code",
      code,
      redirect_uri: obterRedirectUriMp(),
    }).toString(),
  });

  const data = (await res.json()) as TokenMercadoPagoResponse & {
    message?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.message || "Falha ao autenticar no Mercado Pago.",
    );
  }
  return data;
}

export async function obterUsuarioMp(accessToken: string): Promise<{
  id: string;
  email: string | null;
  nickname: string | null;
}> {
  const res = await fetch("https://api.mercadopago.com/users/me", {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    return { id: "", email: null, nickname: null };
  }
  const data = (await res.json()) as {
    id?: number | string;
    email?: string;
    nickname?: string;
  };
  return {
    id: data.id ? String(data.id) : "",
    email: typeof data.email === "string" ? data.email : null,
    nickname: typeof data.nickname === "string" ? data.nickname : null,
  };
}

export async function obterAccessTokenValidoGrupo(
  grupoId: string,
): Promise<string | null> {
  const db = getDb();
  const { data: conta } = await db
    .from("grupos_mercadopago")
    .select("access_token, refresh_token, expires_at")
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!conta?.access_token) return null;

  const expiraMs = conta.expires_at ? new Date(conta.expires_at).getTime() : 0;
  const precisaRefresh =
    Boolean(conta.refresh_token) &&
    expiraMs > 0 &&
    Date.now() > expiraMs - 5 * 60 * 1000;

  if (!precisaRefresh) return conta.access_token;

  const env = getEnv();
  if (!env.MP_CLIENT_ID || !env.MP_CLIENT_SECRET || !conta.refresh_token) {
    return conta.access_token;
  }

  try {
    const res = await fetch("https://api.mercadopago.com/oauth/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        client_id: env.MP_CLIENT_ID,
        client_secret: env.MP_CLIENT_SECRET,
        grant_type: "refresh_token",
        refresh_token: conta.refresh_token,
      }).toString(),
    });
    const refreshed = (await res.json()) as TokenMercadoPagoResponse;
    if (res.ok && refreshed.access_token) {
      const expiresAt =
        typeof refreshed.expires_in === "number"
          ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
          : null;
      await db
        .from("grupos_mercadopago")
        .update({
          access_token: refreshed.access_token,
          refresh_token: refreshed.refresh_token ?? conta.refresh_token,
          expires_at: expiresAt,
          atualizado_em: new Date().toISOString(),
        })
        .eq("grupo_id", grupoId);
      return refreshed.access_token;
    }
  } catch {
    // Mantém o token atual em caso de falha transitória
  }

  return conta.access_token;
}

export interface MpPaymentResponse {
  id: number | string;
  status: string;
  status_detail?: string;
  date_approved?: string | null;
  date_of_expiration?: string | null;
  external_reference?: string | null;
  transaction_amount?: number;
  fee_details?: Array<{ amount?: number; type?: string }>;
  transaction_details?: {
    net_received_amount?: number;
    external_resource_url?: string;
  };
  point_of_interaction?: {
    transaction_data?: {
      qr_code?: string;
      qr_code_base64?: string;
      ticket_url?: string;
    };
  };
}

export async function criarPagamentoPixMp(params: {
  accessToken: string;
  valor: number;
  descricao: string;
  emailPagador: string;
  externalReference: string;
  idempotencyKey: string;
  notificationUrl: string;
}): Promise<MpPaymentResponse> {
  const res = await fetch("https://api.mercadopago.com/v1/payments", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Idempotency-Key": params.idempotencyKey,
    },
    body: JSON.stringify({
      transaction_amount: params.valor,
      description: params.descricao.slice(0, 200),
      payment_method_id: "pix",
      external_reference: params.externalReference,
      notification_url: params.notificationUrl,
      payer: {
        email: params.emailPagador,
      },
    }),
  });

  const data = (await res.json()) as MpPaymentResponse & {
    message?: string;
    cause?: Array<{ description?: string }>;
  };
  if (!res.ok || !data.id) {
    const detalhe =
      data.cause?.[0]?.description || data.message || "Erro ao gerar Pix no Mercado Pago.";
    throw new Error(detalhe);
  }
  return data;
}

export async function consultarPagamentoMp(
  accessToken: string,
  mpPaymentId: string,
): Promise<MpPaymentResponse | null> {
  const res = await fetch(`https://api.mercadopago.com/v1/payments/${mpPaymentId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!res.ok) return null;
  return (await res.json()) as MpPaymentResponse;
}

export function validarAssinaturaWebhookMp(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string;
}): boolean {
  const secret = getEnv().MP_WEBHOOK_SECRET;
  if (!secret?.trim()) {
    console.warn(
      "[SEGURANCA] Webhook Mercado Pago rejeitado: MP_WEBHOOK_SECRET não configurado.",
    );
    return false;
  }
  return verificarAssinaturaWebhookMp({
    secret,
    xSignature: params.xSignature,
    xRequestId: params.xRequestId,
    dataId: params.dataId,
  });
}

export async function confirmarPagamentoMpNoBanco(
  pagamentoMpId: string,
  mpData: MpPaymentResponse,
): Promise<{ ok: boolean; jaProcessado?: boolean }> {
  if (mpData.status !== "approved") {
    if (
      mpData.status === "rejected" ||
      mpData.status === "cancelled" ||
      mpData.status === "refunded"
    ) {
      await getDb()
        .from("pagamentos_mp")
        .update({
          status: mpData.status,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", pagamentoMpId)
        .neq("status", "approved");
    }
    return { ok: false };
  }

  const db = getDb();
  const { data: reg } = await db
    .from("pagamentos_mp")
    .select(
      "id, grupo_id, tipo, inscricao_id, inscricoes_ids, mensalidade_id, membro_id, usuario_id, ano, mes, status, valor_base, valor_cobrado, mp_payment_id, external_reference",
    )
    .eq("id", pagamentoMpId)
    .maybeSingle();

  if (!reg) return { ok: false };
  if (reg.status === "approved") return { ok: true, jaProcessado: true };

  const { valorBruto, taxaMp, valorLiquido } = extrairValoresReaisPagamentoMp(mpData);
  if (
    !pagamentoMpCorrespondeACobranca({
      valorBruto,
      valorCobradoEsperado: Number(reg.valor_cobrado),
      externalReferenceMp: mpData.external_reference,
      externalReferenceEsperada: reg.external_reference,
    })
  ) {
    console.warn(
      "[SEGURANCA] Pagamento MP rejeitado na baixa por divergência de valor ou referência.",
      {
        pagamentoMpId: reg.id,
        valorBruto,
        valorCobrado: reg.valor_cobrado,
      },
    );
    return { ok: false };
  }
  const aprovadoEm = mpData.date_approved || new Date().toISOString();
  const mpPaymentIdStr = String(mpData.id || reg.mp_payment_id || "");

  const { data: atualizado, error: erroUpdate } = await db
    .from("pagamentos_mp")
    .update({
      status: "approved",
      taxa_mp: taxaMp,
      valor_liquido: valorLiquido,
      aprovado_em: aprovadoEm,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", reg.id)
    .neq("status", "approved")
    .select("id")
    .maybeSingle();

  if (erroUpdate || !atualizado) {
    return { ok: true, jaProcessado: true };
  }

  if (reg.tipo === "inscricao") {
    const idsBrutos = Array.isArray(reg.inscricoes_ids)
      ? (reg.inscricoes_ids as unknown[]).filter(
          (id): id is string => typeof id === "string",
        )
      : [];
    const inscIds =
      idsBrutos.length > 0
        ? idsBrutos
        : reg.inscricao_id
          ? [reg.inscricao_id]
          : [];

    if (inscIds.length > 0) {
      const { data: inscRows } = await db
        .from("inscricoes")
        .select("id, situacao, jogos!inner(status)")
        .in("id", inscIds);

      const todasElegiveis =
        (inscRows ?? []).length === inscIds.length &&
        (inscRows ?? []).every((row) => {
          const jogoRel = Array.isArray(row.jogos) ? row.jogos[0] : row.jogos;
          return (
            row.situacao === "ativa" &&
            jogoRel?.status !== "cancelado" &&
            jogoRel?.status !== "encerrado"
          );
        });

      if (!todasElegiveis) {
        await registrarLog({
          grupoId: reg.grupo_id,
          usuarioId: reg.usuario_id,
          acao: "mercadopago.pagamento_tardio_jogo_inativo",
          entidade: "pagamentos_mp",
          entidadeId: reg.id,
          depois: {
            mp_payment_id: mpPaymentIdStr,
            inscricoes_ids: inscIds,
          },
        });
        return { ok: false };
      }

      const partesLiquidas = ratearValorEmPartes(valorLiquido, inscIds.length);
      const partesBrutas = ratearValorEmPartes(valorBruto, inscIds.length);
      const partesTaxas = ratearValorEmPartes(taxaMp, inscIds.length);
      const ehConjunto = inscIds.length > 1;

      for (let idx = 0; idx < inscIds.length; idx++) {
        const inscId = inscIds[idx];
        const codigoTx = ehConjunto
          ? `MP-${mpPaymentIdStr}-${idx + 1}`
          : `MP-${mpPaymentIdStr}`;

        await db
          .from("pagamentos")
          .upsert(
            {
              inscricao_id: inscId,
              valor: partesLiquidas[idx],
              valor_bruto_mp: partesBrutas[idx],
              taxa_mp: partesTaxas[idx],
              valor_liquido_mp: partesLiquidas[idx],
              codigo_transacao: codigoTx,
              data_hora_pix: aprovadoEm,
              origem: "mercadopago",
              pagamento_mp_id: reg.id,
              pix_conjunto_ressalva: ehConjunto,
              contestado: false,
              estornado: false,
              enviado_por: reg.usuario_id,
            },
            { onConflict: "inscricao_id" },
          );

        await db
          .from("inscricoes")
          .update({
            forma_pagamento: "pix",
            status_pagamento: "pago",
            prazo_pagamento: null,
          })
          .eq("id", inscId);
      }
    }
  } else if (reg.tipo === "mensalidade" && reg.membro_id && reg.ano && reg.mes) {
    await db
      .from("mensalidades_membros")
      .upsert(
        {
          grupo_id: reg.grupo_id,
          membro_id: reg.membro_id,
          ano: reg.ano,
          mes: reg.mes,
          valor: valorLiquido,
          valor_bruto_mp: valorBruto,
          taxa_mp: taxaMp,
          status: "pago",
          forma_pagamento: "pix",
          origem: "mercadopago",
          pagamento_mp_id: reg.id,
          codigo_transacao: `MP-${mpPaymentIdStr}`,
          pago_em: aprovadoEm,
          registrado_por: reg.usuario_id,
          atualizado_em: new Date().toISOString(),
        },
        { onConflict: "grupo_id,membro_id,ano,mes" },
      );
  }

  await registrarLog({
    grupoId: reg.grupo_id,
    usuarioId: reg.usuario_id,
    acao: "mercadopago.pagamento_aprovado",
    entidade: "pagamentos_mp",
    entidadeId: reg.id,
    depois: {
      tipo: reg.tipo,
      mp_payment_id: mpPaymentIdStr,
      valor_bruto: valorBruto,
      taxa_mp: taxaMp,
      valor_liquido: valorLiquido,
    },
  });

  return { ok: true };
}

