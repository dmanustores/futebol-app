import { randomUUID } from "node:crypto";
import { z } from "zod";
import { calcularValorComTaxaMp } from "@/src/domain/mercadopago";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { getEnv } from "@/src/server/env";
import { exigirSessao, jsonErro, jsonOk, obterMembroDoGrupo } from "@/src/server/guards";
import {
  criarPagamentoPixMp,
  obterAccessTokenValidoGrupo,
} from "@/src/server/mercadopago";

const criarPixMpSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("inscricao"),
    inscricao_id: z.string().uuid("Inscrição inválida."),
    inscricoes_adicionais_ids: z.array(z.string().uuid()).max(10).optional(),
  }),
  z.object({
    tipo: z.literal("mensalidade"),
    grupo_id: z.string().uuid("Grupo inválido."),
    ano: z.number().int().min(2020).max(2100),
    mes: z.number().int().min(1).max(12),
  }),
]);

/**
 * POST /api/pagamentos/mp/criar
 * Gera uma cobrança Pix direta no Mercado Pago (avulso, Pix conjunto ou mensalidade).
 */
export async function POST(request: Request) {
  const sessaoRes = await exigirSessao();
  if (!sessaoRes.ok) return sessaoRes.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarPixMpSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const usuario = sessaoRes.dados;
  const emailPagador = usuario.email || "jogador@peneirafc.com.br";
  const notificationUrl = `${getEnv().APP_URL.replace(/\/+$/, "")}/api/webhooks/mercadopago`;

  if (parsed.data.tipo === "inscricao") {
    const { inscricao_id, inscricoes_adicionais_ids } = parsed.data;
    const { data: insc, error: erroInsc } = await db
      .from("inscricoes")
      .select(
        "id, jogo_id, membro_id, tipo, situacao, status_pagamento, eh_convidado, jogos!inner(id, grupo_id, valor, status, grupos!inner(nome, config))",
      )
      .eq("id", inscricao_id)
      .maybeSingle();

    if (erroInsc) return jsonErro("falha_banco", 500);
    if (!insc || insc.situacao !== "ativa") {
      return jsonErro("Inscrição não encontrada.", 404, "nao_encontrado");
    }

    const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;
    const grupo = jogo?.grupos
      ? Array.isArray(jogo.grupos)
        ? jogo.grupos[0]
        : jogo.grupos
      : null;

    if (!jogo || !grupo) return jsonErro("jogo_nao_encontrado", 404);

    const membro = await obterMembroDoGrupo(jogo.grupo_id, usuario.id);
    if (!membro || (insc.membro_id !== membro.id && !membro.papel_adm && !usuario.is_superadmin)) {
      return jsonErro("sem_permissao", 403);
    }

    if (!["aberto", "fechado", "sorteado"].includes(jogo.status)) {
      return jsonErro(
        "Este jogo não está aceitando pagamentos.",
        409,
        "jogo_nao_aceita_pagamento",
      );
    }

    if (insc.status_pagamento === "pago" || insc.status_pagamento === "mensalista") {
      return jsonErro("Esta inscrição já está quitada.", 409, "ja_pago");
    }

    if (insc.tipo !== "titular") {
      return jsonErro(
        "Apenas jogadores na lista de titulares podem realizar o pagamento. Suplentes só pagam caso sejam promovidos para a lista titular.",
        409,
        "suplente_nao_paga",
      );
    }

    const cfg = extrairConfigGrupo(grupo.config);
    if (!cfg.mp_pix_ativo) {
      return jsonErro(
        "Pix automático via Mercado Pago não está habilitado neste grupo.",
        409,
        "mp_pix_desativado",
      );
    }

    const accessToken = await obterAccessTokenValidoGrupo(jogo.grupo_id);
    if (!accessToken) {
      return jsonErro(
        "Conta Mercado Pago do grupo não está conectada.",
        409,
        "mp_nao_conectado",
      );
    }

    const extrasUnicos = Array.from(
      new Set((inscricoes_adicionais_ids ?? []).filter((id) => id !== inscricao_id)),
    );
    if (extrasUnicos.length > 0) {
      const { data: extrasRows } = await db
        .from("inscricoes")
        .select("id, jogo_id, tipo, situacao, status_pagamento")
        .in("id", extrasUnicos);
      const validos = (extrasRows ?? []).filter(
        (e) =>
          e.jogo_id === insc.jogo_id &&
          e.situacao === "ativa" &&
          e.tipo === "titular" &&
          e.status_pagamento !== "pago" &&
          e.status_pagamento !== "mensalista",
      );
      if (validos.length !== extrasUnicos.length) {
        return jsonErro(
          "Uma ou mais vagas adicionais do Pix conjunto são inválidas ou já estão pagas.",
          409,
          "inscricao_adicional_invalida",
        );
      }
    }

    const todasIds = [inscricao_id, ...extrasUnicos];
    const valorJogo = Number(jogo.valor) || 0;
    const valorBase = Number((valorJogo * todasIds.length).toFixed(2));
    if (valorBase <= 0) {
      return jsonErro("Valor do jogo inválido para cobrança.", 400, "valor_invalido");
    }

    const taxaModo = cfg.mp_taxa_modo ?? "absorver";
    const calculo = calcularValorComTaxaMp(valorBase, taxaModo);
    const externalReference = `insc_${inscricao_id}_${Date.now()}`;
    const idempotencyKey = randomUUID();

    try {
      const mpRes = await criarPagamentoPixMp({
        accessToken,
        valor: calculo.valorCobrado,
        descricao:
          todasIds.length > 1
            ? `${grupo.nome} · Pelada (${todasIds.length} vagas)`
            : `${grupo.nome} · Pelada`,
        emailPagador,
        externalReference,
        idempotencyKey,
        notificationUrl,
      });

      const txData = mpRes.point_of_interaction?.transaction_data;
      const { data: salvo, error: erroInsert } = await db
        .from("pagamentos_mp")
        .insert({
          grupo_id: jogo.grupo_id,
          tipo: "inscricao",
          inscricao_id,
          inscricoes_ids: todasIds,
          membro_id: insc.membro_id,
          usuario_id: usuario.id,
          mp_payment_id: String(mpRes.id),
          external_reference: externalReference,
          idempotency_key: idempotencyKey,
          status: "pending",
          valor_base: calculo.valorBase,
          valor_cobrado: calculo.valorCobrado,
          taxa_mp: calculo.taxaEstimada,
          valor_liquido: calculo.valorLiquidoEstimado,
          taxa_modo: taxaModo,
          qr_code: txData?.qr_code ?? null,
          qr_code_base64: txData?.qr_code_base64 ?? null,
          ticket_url: txData?.ticket_url ?? null,
          expira_em: mpRes.date_of_expiration ?? null,
        })
        .select("id")
        .single();

      if (erroInsert || !salvo) {
        return jsonErro("Não foi possível salvar a cobrança Pix.", 500, "falha_banco");
      }

      return jsonOk({
        pagamentoMpId: salvo.id,
        mpPaymentId: String(mpRes.id),
        valorBase: calculo.valorBase,
        valorCobrado: calculo.valorCobrado,
        taxaEstimada: calculo.taxaEstimada,
        taxaModo,
        quantidadeVagas: todasIds.length,
        qrCode: txData?.qr_code ?? null,
        qrCodeBase64: txData?.qr_code_base64 ?? null,
        ticketUrl: txData?.ticket_url ?? null,
        expiraEm: mpRes.date_of_expiration ?? null,
      });
    } catch (err) {
      return jsonErro(
        err instanceof Error ? err.message : "Falha ao gerar Pix no Mercado Pago.",
        502,
        "erro_mercadopago",
      );
    }
  }

  // Cobrança de Mensalidade
  const { grupo_id, ano, mes } = parsed.data;
  const membro = await obterMembroDoGrupo(grupo_id, usuario.id);
  if (!membro || membro.status !== "ativo") {
    return jsonErro("sem_permissao", 403);
  }

  const { data: grupo } = await db
    .from("grupos")
    .select("id, nome, config")
    .eq("id", grupo_id)
    .maybeSingle();
  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const cfg = extrairConfigGrupo(grupo.config);
  if (!cfg.mensalidade_ativa || !cfg.mp_pix_ativo) {
    return jsonErro(
      "Mensalidade via Mercado Pago não está habilitada neste grupo.",
      409,
      "mp_pix_desativado",
    );
  }

  const valorBase = Number(cfg.valor_mensalidade ?? 0);
  if (valorBase <= 0) {
    return jsonErro("Valor da mensalidade não configurado.", 400, "valor_invalido");
  }

  const { data: mensAtual } = await db
    .from("mensalidades_membros")
    .select("id, status")
    .eq("grupo_id", grupo_id)
    .eq("membro_id", membro.id)
    .eq("ano", ano)
    .eq("mes", mes)
    .maybeSingle();

  if (mensAtual?.status === "pago" || mensAtual?.status === "isento") {
    return jsonErro("Esta mensalidade já está quitada.", 409, "ja_pago");
  }

  const accessToken = await obterAccessTokenValidoGrupo(grupo_id);
  if (!accessToken) {
    return jsonErro("Conta Mercado Pago do grupo não conectada.", 409, "mp_nao_conectado");
  }

  const taxaModo = cfg.mp_taxa_modo ?? "absorver";
  const calculo = calcularValorComTaxaMp(valorBase, taxaModo);
  const externalReference = `mens_${grupo_id}_${membro.id}_${ano}_${mes}_${Date.now()}`;
  const idempotencyKey = randomUUID();

  try {
    const mpRes = await criarPagamentoPixMp({
      accessToken,
      valor: calculo.valorCobrado,
      descricao: `${grupo.nome} · Mensalidade ${String(mes).padStart(2, "0")}/${ano}`,
      emailPagador,
      externalReference,
      idempotencyKey,
      notificationUrl,
    });

    const txData = mpRes.point_of_interaction?.transaction_data;
    const { data: salvo, error: erroInsert } = await db
      .from("pagamentos_mp")
      .insert({
        grupo_id,
        tipo: "mensalidade",
        mensalidade_id: mensAtual?.id ?? null,
        membro_id: membro.id,
        usuario_id: usuario.id,
        ano,
        mes,
        mp_payment_id: String(mpRes.id),
        external_reference: externalReference,
        idempotency_key: idempotencyKey,
        status: "pending",
        valor_base: calculo.valorBase,
        valor_cobrado: calculo.valorCobrado,
        taxa_mp: calculo.taxaEstimada,
        valor_liquido: calculo.valorLiquidoEstimado,
        taxa_modo: taxaModo,
        qr_code: txData?.qr_code ?? null,
        qr_code_base64: txData?.qr_code_base64 ?? null,
        ticket_url: txData?.ticket_url ?? null,
        expira_em: mpRes.date_of_expiration ?? null,
      })
      .select("id")
      .single();

    if (erroInsert || !salvo) {
      return jsonErro("Não foi possível salvar a cobrança Pix.", 500, "falha_banco");
    }

    return jsonOk({
      pagamentoMpId: salvo.id,
      mpPaymentId: String(mpRes.id),
      valorBase: calculo.valorBase,
      valorCobrado: calculo.valorCobrado,
      taxaEstimada: calculo.taxaEstimada,
      taxaModo,
      qrCode: txData?.qr_code ?? null,
      qrCodeBase64: txData?.qr_code_base64 ?? null,
      ticketUrl: txData?.ticket_url ?? null,
      expiraEm: mpRes.date_of_expiration ?? null,
    });
  } catch (err) {
    return jsonErro(
      err instanceof Error ? err.message : "Falha ao gerar Pix no Mercado Pago.",
      502,
      "erro_mercadopago",
    );
  }
}
