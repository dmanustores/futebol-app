import {
  confirmarAssinaturaMpNoBanco,
  obterTokenMpPlataforma,
} from "@/src/server/assinaturas-mp";
import { getDb } from "@/src/server/db";
import { jsonErro, jsonOk } from "@/src/server/guards";
import {
  confirmarPagamentoMpNoBanco,
  consultarPagamentoMp,
  obterAccessTokenValidoGrupo,
  validarAssinaturaWebhookMp,
} from "@/src/server/mercadopago";

/**
 * POST /api/webhooks/mercadopago
 * Recebe notificações de pagamento do Mercado Pago, valida assinatura e confirma de forma idempotente.
 */
export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const dataObj =
    body.data && typeof body.data === "object"
      ? (body.data as Record<string, unknown>)
      : {};
  const mpPaymentId =
    (typeof dataObj.id === "string" || typeof dataObj.id === "number"
      ? String(dataObj.id)
      : null) ??
    url.searchParams.get("data.id") ??
    url.searchParams.get("id");

  const tipoEvento =
    (typeof body.type === "string" ? body.type : null) ??
    url.searchParams.get("topic") ??
    "payment";

  if (!mpPaymentId || (tipoEvento !== "payment" && tipoEvento !== "payment.updated")) {
    return jsonOk({ ignored: true });
  }

  const assinaturaValida = validarAssinaturaWebhookMp({
    xSignature: request.headers.get("x-signature"),
    xRequestId: request.headers.get("x-request-id"),
    dataId: mpPaymentId,
  });

  if (!assinaturaValida) {
    return jsonErro("assinatura_invalida", 401);
  }

  const { data: reg } = await getDb()
    .from("pagamentos_mp")
    .select("id, grupo_id, status")
    .eq("mp_payment_id", mpPaymentId)
    .maybeSingle();

  if (!reg) {
    const { data: regAssinatura } = await getDb()
      .from("assinaturas_pagamentos")
      .select("id, status")
      .eq("mp_payment_id", mpPaymentId)
      .maybeSingle();

    if (!regAssinatura) {
      return jsonOk({ ok: true, desconhecido: true });
    }

    if (regAssinatura.status === "approved") {
      return jsonOk({ ok: true, jaProcessado: true });
    }

    const tokenPlataforma = obterTokenMpPlataforma();
    if (!tokenPlataforma) {
      return jsonErro("token_plataforma_ausente", 409);
    }

    const mpDataAssinatura = await consultarPagamentoMp(
      tokenPlataforma,
      mpPaymentId,
    );
    if (!mpDataAssinatura) {
      return jsonErro("falha_consulta_mp", 502);
    }

    const resAssinatura = await confirmarAssinaturaMpNoBanco(
      regAssinatura.id,
      mpDataAssinatura,
    );
    return jsonOk(resAssinatura);
  }

  if (reg.status === "approved") {
    return jsonOk({ ok: true, jaProcessado: true });
  }

  const token = await obterAccessTokenValidoGrupo(reg.grupo_id);
  if (!token) {
    return jsonErro("token_grupo_ausente", 409);
  }

  const mpData = await consultarPagamentoMp(token, mpPaymentId);
  if (!mpData) {
    return jsonErro("falha_consulta_mp", 502);
  }

  const res = await confirmarPagamentoMpNoBanco(reg.id, mpData);
  return jsonOk(res);
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
