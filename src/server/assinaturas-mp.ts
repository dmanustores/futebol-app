import "server-only";
import { randomUUID } from "node:crypto";
import {
  calcularNovaValidadeAssinatura,
  CICLO_ASSINATURA_DIAS,
  NOMES_PLANOS,
  PRECOS_PLANOS,
  type PlanoAssinatura,
} from "@/src/domain/planos";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { registrarLog } from "@/src/server/logs";
import {
  consultarPagamentoMp,
  criarPagamentoPixMp,
} from "@/src/server/mercadopago";

export function obterTokenMpPlataforma(): string | null {
  try {
    return getEnv().MP_PLATFORM_ACCESS_TOKEN?.trim() || null;
  } catch {
    return process.env.MP_PLATFORM_ACCESS_TOKEN?.trim() || null;
  }
}

export function mpPlataformaEstaConfigurado(): boolean {
  return Boolean(obterTokenMpPlataforma());
}

/**
 * Gera cobrança Pix na conta Mercado Pago da plataforma para assinatura do grupo.
 */
export async function criarCobrancaPixAssinaturaMp(params: {
  grupoId: string;
  grupoNome: string;
  usuarioId: string;
  emailPagador: string;
  plano: PlanoAssinatura;
  versaoTermo: string;
  aceiteTermosEm: string;
}) {
  const token = obterTokenMpPlataforma();
  if (!token) {
    throw new Error("MP_PLATFORM_ACCESS_TOKEN não configurado.");
  }

  const valor = PRECOS_PLANOS[params.plano];
  const externalReference = `assinatura:${randomUUID()}`;
  const idempotencyKey = randomUUID();
  const baseUrl = getEnv().APP_URL.replace(/\/+$/, "");
  const notificationUrl = `${baseUrl}/api/webhooks/mercadopago`;

  const mpRes = await criarPagamentoPixMp({
    accessToken: token,
    valor,
    descricao: `Peneira FC · Plano ${NOMES_PLANOS[params.plano]} (${params.grupoNome})`,
    emailPagador: params.emailPagador,
    externalReference,
    idempotencyKey,
    notificationUrl,
  });

  const qr = mpRes.point_of_interaction?.transaction_data;
  const db = getDb();
  const { data: registro, error } = await db
    .from("assinaturas_pagamentos")
    .insert({
      grupo_id: params.grupoId,
      usuario_id: params.usuarioId,
      plano: params.plano,
      origem: "mercadopago",
      mp_payment_id: String(mpRes.id),
      external_reference: externalReference,
      idempotency_key: idempotencyKey,
      status: "pending",
      valor,
      dias_concedidos: CICLO_ASSINATURA_DIAS,
      aceite_termos_em: params.aceiteTermosEm,
      versao_termo: params.versaoTermo,
      qr_code: qr?.qr_code ?? null,
      qr_code_base64: qr?.qr_code_base64 ?? null,
      ticket_url: qr?.ticket_url ?? null,
      expira_em: mpRes.date_of_expiration ?? null,
      observacao: `Pix MP Plano ${NOMES_PLANOS[params.plano]}`,
    })
    .select(
      "id, plano, origem, status, valor, dias_concedidos, aceite_termos_em, versao_termo, qr_code, qr_code_base64, ticket_url, expira_em, criado_em",
    )
    .single();

  if (error || !registro) {
    throw new Error("Falha ao salvar cobrança Pix da assinatura.");
  }

  return registro;
}

/**
 * Confirma (de forma idempotente) o pagamento da assinatura no banco e libera +30 dias no grupo.
 */
export async function confirmarAssinaturaMpNoBanco(
  assinaturaPagamentoId: string,
  mpData: NonNullable<Awaited<ReturnType<typeof consultarPagamentoMp>>>,
): Promise<{ ok: boolean; status: string; jaProcessado?: boolean }> {
  const db = getDb();
  const { data: reg } = await db
    .from("assinaturas_pagamentos")
    .select(
      "id, grupo_id, usuario_id, plano, status, valor, dias_concedidos, external_reference",
    )
    .eq("id", assinaturaPagamentoId)
    .maybeSingle();

  if (!reg) return { ok: false, status: "nao_encontrado" };
  if (reg.status === "approved") {
    return { ok: true, status: "approved", jaProcessado: true };
  }

  if (
    reg.external_reference &&
    mpData.external_reference &&
    reg.external_reference !== mpData.external_reference
  ) {
    console.error("[SEGURANCA] external_reference divergente em assinatura MP", {
      id: reg.id,
      esperado: reg.external_reference,
      recebido: mpData.external_reference,
    });
    return { ok: false, status: "divergente" };
  }

  if (mpData.status === "approved") {
    const valorPago = Number(mpData.transaction_amount ?? 0);
    if (valorPago + 0.01 < Number(reg.valor)) {
      console.error("[SEGURANCA] valor pago menor que assinatura MP", {
        id: reg.id,
        esperado: reg.valor,
        recebido: valorPago,
      });
      return { ok: false, status: "valor_divergente" };
    }

    const agora = new Date();
    const agoraIso = mpData.date_approved ?? agora.toISOString();

    const { data: atualizado, error: erroUpdatePag } = await db
      .from("assinaturas_pagamentos")
      .update({
        status: "approved",
        aprovado_em: agoraIso,
        atualizado_em: agora.toISOString(),
      })
      .eq("id", reg.id)
      .neq("status", "approved")
      .select("id")
      .maybeSingle();

    if (erroUpdatePag) return { ok: false, status: "falha_banco" };
    if (!atualizado) {
      return { ok: true, status: "approved", jaProcessado: true };
    }

    const { data: grupo } = await db
      .from("grupos")
      .select("plano_valido_ate, config")
      .eq("id", reg.grupo_id)
      .maybeSingle();

    const novaValidade = calcularNovaValidadeAssinatura(
      grupo?.plano_valido_ate,
      reg.dias_concedidos,
      agora,
    );
    const configAtual =
      grupo?.config &&
      typeof grupo.config === "object" &&
      !Array.isArray(grupo.config)
        ? (grupo.config as Record<string, unknown>)
        : {};

    await db
      .from("grupos")
      .update({
        plano: reg.plano,
        plano_status: "ativo",
        plano_valido_ate: novaValidade,
        config: {
          ...configAtual,
          plano: reg.plano,
        },
      })
      .eq("id", reg.grupo_id);

    await registrarLog({
      grupoId: reg.grupo_id,
      usuarioId: reg.usuario_id,
      acao: "assinatura_paga_mp",
      entidade: "assinaturas_pagamentos",
      entidadeId: reg.id,
      depois: {
        plano: reg.plano,
        valor: reg.valor,
        plano_valido_ate: novaValidade,
      },
    });

    return { ok: true, status: "approved" };
  }

  if (mpData.status === "rejected" || mpData.status === "cancelled") {
    await db
      .from("assinaturas_pagamentos")
      .update({
        status: mpData.status,
        atualizado_em: new Date().toISOString(),
      })
      .eq("id", reg.id);
    return { ok: true, status: mpData.status };
  }

  return { ok: true, status: mpData.status };
}
