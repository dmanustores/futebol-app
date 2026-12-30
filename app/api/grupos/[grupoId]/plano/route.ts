import { connection } from "next/server";
import { z } from "zod";
import { VERSAO_TERMO_LGPD } from "@/src/domain/lgpd";
import {
  calcularSituacaoPlano,
  CARENCIA_DIAS_POS_VENCIMENTO,
  CICLO_ASSINATURA_DIAS,
  obterPermissoesPlano,
  PRAZO_ARREPENDIMENTO_DIAS,
  PRECOS_PLANOS,
  TRIAL_DIAS_PADRAO,
} from "@/src/domain/planos";
import {
  confirmarAssinaturaMpNoBanco,
  criarCobrancaPixAssinaturaMp,
  mpPlataformaEstaConfigurado,
  obterTokenMpPlataforma,
} from "@/src/server/assinaturas-mp";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { consultarPagamentoMp } from "@/src/server/mercadopago";

const solicitarAssinaturaSchema = z.object({
  plano: z.enum(["basic", "pro"]),
  aceitouTermos: z.literal(true, {
    error:
      "É obrigatório ler e aceitar os Termos de Uso, Assinatura e Cancelamento.",
  }),
});

/**
 * GET /api/grupos/[grupoId]/plano:
 * Retorna situação atual da assinatura do grupo, permissões e histórico de solicitações/pagamentos.
 * Se receber ?pagamentoId=..., consulta também o status ao vivo no Mercado Pago (polling).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "adm");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const url = new URL(request.url);
  const pagamentoId = url.searchParams.get("pagamentoId")?.trim();

  if (pagamentoId) {
    const tokenPlataforma = obterTokenMpPlataforma();
    if (tokenPlataforma) {
      const { data: pagPend } = await db
        .from("assinaturas_pagamentos")
        .select("id, status, mp_payment_id")
        .eq("id", pagamentoId)
        .eq("grupo_id", grupoId)
        .maybeSingle();

      if (pagPend && pagPend.status === "pending" && pagPend.mp_payment_id) {
        const mpData = await consultarPagamentoMp(
          tokenPlataforma,
          pagPend.mp_payment_id,
        );
        if (mpData && mpData.status !== "pending") {
          await confirmarAssinaturaMpNoBanco(pagPend.id, mpData);
        }
      }
    }
  }

  const [{ data: grupo, error }, { data: pagamentos }] = await Promise.all([
    db
      .from("grupos")
      .select(
        "id, nome, plano, plano_status, trial_ate, plano_valido_ate, assinatura_aceite_em, assinatura_aceite_versao",
      )
      .eq("id", grupoId)
      .maybeSingle(),
    db
      .from("assinaturas_pagamentos")
      .select(
        "id, plano, origem, status, valor, dias_concedidos, aceite_termos_em, versao_termo, qr_code, qr_code_base64, ticket_url, expira_em, aprovado_em, observacao, criado_em",
      )
      .eq("grupo_id", grupoId)
      .order("criado_em", { ascending: false })
      .limit(10),
  ]);

  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const situacao = calcularSituacaoPlano(grupo);
  const permissoes = obterPermissoesPlano(situacao.planoEfetivo);

  return jsonOk({
    grupo: {
      id: grupo.id,
      nome: grupo.nome,
      assinatura_aceite_em: grupo.assinatura_aceite_em,
      assinatura_aceite_versao: grupo.assinatura_aceite_versao,
    },
    situacao,
    permissoes,
    regras: {
      precos: PRECOS_PLANOS,
      trialDias: TRIAL_DIAS_PADRAO,
      cicloDias: CICLO_ASSINATURA_DIAS,
      carenciaDias: CARENCIA_DIAS_POS_VENCIMENTO,
      arrependimentoDias: PRAZO_ARREPENDIMENTO_DIAS,
      versaoTermoAtual: VERSAO_TERMO_LGPD,
    },
    mpPlataformaConfigurado: mpPlataformaEstaConfigurado(),
    historicoPagamentos: pagamentos ?? [],
  });
}

/**
 * POST /api/grupos/[grupoId]/plano:
 * Registra o aceite formal dos Termos pelo ADM e gera cobrança Pix no Mercado Pago (se configurado).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "adm");
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = solicitarAssinaturaSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const { plano } = parsed.data;
  const agoraIso = new Date().toISOString();
  const db = getDb();

  const { data: grupo, error: erroGrupo } = await db
    .from("grupos")
    .update({
      assinatura_aceite_em: agoraIso,
      assinatura_aceite_por: auth.dados.usuario.id,
      assinatura_aceite_versao: VERSAO_TERMO_LGPD,
    })
    .eq("id", grupoId)
    .select("id, nome")
    .single();

  if (erroGrupo || !grupo) return jsonErro("falha_banco", 500);

  if (mpPlataformaEstaConfigurado()) {
    try {
      const emailPagador =
        auth.dados.usuario.email?.trim() ||
        `adm-${auth.dados.usuario.id.slice(0, 8)}@peneirafc.app.br`;

      const pagamento = await criarCobrancaPixAssinaturaMp({
        grupoId,
        grupoNome: grupo.nome,
        usuarioId: auth.dados.usuario.id,
        emailPagador,
        plano,
        versaoTermo: VERSAO_TERMO_LGPD,
        aceiteTermosEm: agoraIso,
      });

      await registrarLog({
        grupoId,
        usuarioId: auth.dados.usuario.id,
        acao: "assinatura_pix_gerado",
        entidade: "assinaturas_pagamentos",
        entidadeId: pagamento.id,
        depois: {
          plano,
          valor: pagamento.valor,
          versao_termo: VERSAO_TERMO_LGPD,
        },
      });

      return jsonOk({ ok: true, mpConfigurado: true, pagamento }, 201);
    } catch (err) {
      return jsonErro(
        err instanceof Error ? err.message : "Falha ao gerar Pix no Mercado Pago.",
        502,
        "falha_mp",
        err,
      );
    }
  }

  const valor = PRECOS_PLANOS[plano];
  const { data: pagamento, error: erroPag } = await db
    .from("assinaturas_pagamentos")
    .insert({
      grupo_id: grupoId,
      usuario_id: auth.dados.usuario.id,
      plano,
      origem: "mercadopago",
      status: "pending",
      valor,
      dias_concedidos: CICLO_ASSINATURA_DIAS,
      aceite_termos_em: agoraIso,
      versao_termo: VERSAO_TERMO_LGPD,
      observacao: "Solicitação registrada com aceite dos termos (aguardando Pix)",
    })
    .select(
      "id, plano, origem, status, valor, dias_concedidos, aceite_termos_em, versao_termo, criado_em",
    )
    .single();

  if (erroPag || !pagamento) {
    return jsonErro("Não foi possível registrar a solicitação.", 500, "falha_banco");
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "assinatura_solicitada",
    entidade: "assinaturas_pagamentos",
    entidadeId: pagamento.id,
    depois: {
      plano,
      valor,
      versao_termo: VERSAO_TERMO_LGPD,
      aceite_termos_em: agoraIso,
    },
  });

  return jsonOk({ ok: true, mpConfigurado: false, pagamento }, 201);
}
