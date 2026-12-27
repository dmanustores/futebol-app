import "server-only";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import {
  processarRemocoesEPromocoes,
  type InscricaoDominio,
} from "@/src/domain/inscricao";
import { calcularLimitesListaGrupo, extrairConfigGrupo } from "@/src/schemas/grupos";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";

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
      "id, membro_id, eh_convidado, convidado_nome, tipo, ordem, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, membros!inscricoes_membro_id_fkey(apelido)",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa");

  if (!rows || rows.length === 0) {
    return { removidos: 0, promovidos: 0 };
  }

  const configGrupo = extrairConfigGrupo(grupo?.config);
  const limites = calcularLimitesListaGrupo(configGrupo);

  const resultado = processarRemocoesEPromocoes(rows as InscricaoDominio[], {
    agora,
    prazoPagamentoPadrao: rodada.dataHoraPrazoPagamento,
    limitePromocao: rodada.dataHoraLimitePromocao,
    janelaSuplenteMinutos: rodada.janelaSuplenteMinutos,
    maxTitulares: limites.vagasTitulares,
    promoverSuplenteAntesPrazo: Boolean(
      configGrupo.promover_suplente_antes_prazo,
    ),
  });

  const apelidoPorInscricaoId = new Map<string, string>();
  for (const r of rows as Array<{
    id: string;
    eh_convidado?: boolean;
    convidado_nome?: string | null;
    membros?: { apelido?: string | null } | Array<{ apelido?: string | null }> | null;
  }>) {
    const membroRel = Array.isArray(r.membros) ? r.membros[0] : r.membros;
    const apelido = r.eh_convidado
      ? `${r.convidado_nome || "Convidado"} (convidado)`
      : membroRel?.apelido || "Um suplente";
    apelidoPorInscricaoId.set(r.id, apelido);
  }

  // 1. Move titulares não pagos para o fim da lista de suplentes (em paralelo)
  const rebaixadosRes = await Promise.all(
    resultado.rebaixadosNaoPagos.map(async (rebaixado) => {
      const { data: rebaixadoAtualizado } = await db
        .from("inscricoes")
        .update({
          tipo: "suplente",
          ordem: rebaixado.novaOrdemSuplente,
          promovido_em: null,
          prazo_pagamento: rebaixado.prazoPagamentoExpirado,
        })
        .eq("id", rebaixado.inscricaoId)
        .eq("situacao", "ativa")
        .eq("tipo", "titular")
        .select("id")
        .maybeSingle();

      return rebaixadoAtualizado ? rebaixado : null;
    }),
  );
  const rebaixadosConfirmados = rebaixadosRes.filter(
    (item): item is NonNullable<typeof item> => item !== null,
  );
  const removidosEfetivos = rebaixadosConfirmados.length;

  // 2. Aplica promoções de suplentes no banco (em paralelo)
  const promovidosRes = await Promise.all(
    resultado.promovidos.map(async (promo) => {
      const { data: promoAtualizado } = await db
        .from("inscricoes")
        .update({
          tipo: "titular",
          ordem: promo.novaOrdemTitular,
          promovido_em: promo.promovidoEm,
          prazo_pagamento: promo.novoPrazoPagamento,
        })
        .eq("id", promo.inscricaoId)
        .eq("situacao", "ativa")
        .eq("tipo", "suplente")
        .select("id")
        .maybeSingle();

      return promoAtualizado ? promo : null;
    }),
  );
  const promovidosConfirmados = promovidosRes.filter(
    (item): item is NonNullable<typeof item> => item !== null,
  );
  const promovidosEfetivos = promovidosConfirmados.length;

  if (rebaixadosConfirmados.length > 0 || promovidosConfirmados.length > 0) {
    await executarEmBackground("PROMOCAO_SUPLENTES", async () => {
      const tarefasLogs = [
        ...rebaixadosConfirmados.map((rebaixado) =>
          registrarLog({
            grupoId: jogo.grupo_id,
            acao: "inscricao_rebaixada_nao_pago",
            entidade: "inscricoes",
            entidadeId: rebaixado.inscricaoId,
            antes: { tipo: "titular", situacao: "ativa" },
            depois: {
              tipo: "suplente",
              ordem: rebaixado.novaOrdemSuplente,
              situacao: "ativa",
              com_advertencia: false,
            },
          }),
        ),
        ...promovidosConfirmados.map((promo) =>
          registrarLog({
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
          }),
        ),
      ];

      const tarefasNotificacoes = promovidosConfirmados.map((promo) => {
        const apelidoPromo =
          apelidoPorInscricaoId.get(promo.inscricaoId) ?? "Um suplente";
          const statusPagamentoTexto = promo.jaConfirmadoNoLocal
          ? "Presença já confirmada."
          : "Acesse o app para confirmar o pagamento dentro do prazo.";

        return criarAvisoENotificar({
          grupoId: jogo.grupo_id,
          tipo: "suplente_promovido",
          tituloPush: "Vaga liberada na lista!",
          texto: `🔄 ${apelidoPromo} foi promovido(a) da suplência para a lista titular da partida! ${statusPagamentoTexto}`,
          urlPush: `/minha-inscricao?grupoId=${jogo.grupo_id}`,
          variaveisTemplate: {
            jogador: apelidoPromo,
            status_pagamento: statusPagamentoTexto,
            pagamento_confirmado: promo.jaConfirmadoNoLocal ? "1" : "0",
            pagamento_local: promo.pagamentoLocal ? "1" : "0",
          },
        });
      });

      await Promise.all([...tarefasLogs, ...tarefasNotificacoes]);
    });
  }

  // 3. Se o jogo estava marcado como fechado antes do horário de fechamento da lista e possui menos ativos que o limite, reabre para "aberto"
  if (
    jogo.status === "fechado" &&
    agora.getTime() < rodada.dataHoraFechamentoLista.getTime()
  ) {
    await reabrirListaSeHouverVaga(jogoId, limites.vagasTotais);
  }

  return {
    removidos: removidosEfetivos,
    promovidos: promovidosEfetivos,
  };
}

/**
 * Reabre a lista de "fechado" para "aberto" caso haja menos inscrições ativas do que o limite total do grupo.
 */
export async function reabrirListaSeHouverVaga(
  jogoId: string,
  vagasTotais: number,
): Promise<boolean> {
  const db = getDb();
  const { count } = await db
    .from("inscricoes")
    .select("id", { count: "exact", head: true })
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa");

  if (typeof count === "number" && count < vagasTotais) {
    const { data: reaberto } = await db
      .from("jogos")
      .update({ status: "aberto" })
      .eq("id", jogoId)
      .eq("status", "fechado")
      .eq("fechado_manual", false)
      .select("id")
      .maybeSingle();

    return Boolean(reaberto);
  }
  return false;
}
