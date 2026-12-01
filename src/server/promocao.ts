import "server-only";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import {
  processarRemocoesEPromocoes,
  type InscricaoDominio,
} from "@/src/domain/inscricao";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";

export interface ResumoPromocaoServidor {
  removidos: number;
  promovidos: number;
}

export interface ContextoPromocaoPreCarregado {
  jogo: {
    id: string;
    grupo_id: string;
    data_hora: string;
    status: string;
  };
  grupo: {
    fuso: string | null;
    config: unknown;
  };
}

/**
 * Executa de forma idempotente as remoções por prazo vencido e promoções
 * automáticas de suplentes para um jogo aberto ou fechado.
 */
export async function executarPromocoesERemocoesJogo(
  jogoId: string,
  agora = new Date(),
  contexto?: ContextoPromocaoPreCarregado,
): Promise<ResumoPromocaoServidor> {
  const db = getDb();

  const jogo =
    contexto?.jogo ??
    (
      await db
        .from("jogos")
        .select("id, grupo_id, data_hora, status")
        .eq("id", jogoId)
        .maybeSingle()
    ).data;

  if (!jogo || !["aberto", "fechado"].includes(jogo.status)) {
    return { removidos: 0, promovidos: 0 };
  }

  const grupo =
    contexto?.grupo ??
    (
      await db
        .from("grupos")
        .select("fuso, config")
        .eq("id", jogo.grupo_id)
        .maybeSingle()
    ).data;

  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );

  const { data: rows } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, tipo, ordem, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa");

  if (!rows || rows.length === 0) {
    return { removidos: 0, promovidos: 0 };
  }

  const resultado = processarRemocoesEPromocoes(rows as InscricaoDominio[], {
    agora,
    prazoPagamentoPadrao: rodada.dataHoraPrazoPagamento,
    limitePromocao: rodada.dataHoraLimitePromocao,
    janelaSuplenteMinutos: rodada.janelaSuplenteMinutos,
  });

  // 1. Aplica remoções de não pagos no banco
  if (resultado.removidosNaoPagosIds.length > 0) {
    await db
      .from("inscricoes")
      .update({ situacao: "removida_nao_pago" })
      .in("id", resultado.removidosNaoPagosIds)
      .eq("situacao", "ativa");

    for (const id of resultado.removidosNaoPagosIds) {
      await registrarLog({
        grupoId: jogo.grupo_id,
        acao: "inscricao_removida_nao_pago",
        entidade: "inscricoes",
        entidadeId: id,
        antes: { situacao: "ativa" },
        depois: { situacao: "removida_nao_pago" },
      });
    }
  }

  // 2. Aplica promoções de suplentes no banco
  for (const promo of resultado.promovidos) {
    await db
      .from("inscricoes")
      .update({
        tipo: "titular",
        ordem: promo.novaOrdemTitular,
        promovido_em: promo.promovidoEm,
        prazo_pagamento: promo.novoPrazoPagamento,
      })
      .eq("id", promo.inscricaoId)
      .eq("situacao", "ativa")
      .eq("tipo", "suplente");

    await registrarLog({
      grupoId: jogo.grupo_id,
      acao: "suplente_promovido",
      entidade: "inscricoes",
      entidadeId: promo.inscricaoId,
      antes: { tipo: "suplente" },
      depois: {
        tipo: "titular",
        ordem: promo.novaOrdemTitular,
        prazo_pagamento: promo.novoPrazoPagamento,
        ja_confirmado_local: promo.jaConfirmadoNoLocal,
      },
    });
  }

  return {
    removidos: resultado.removidosNaoPagosIds.length,
    promovidos: resultado.promovidos.length,
  };
}
