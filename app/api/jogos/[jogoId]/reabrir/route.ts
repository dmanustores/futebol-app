import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";

/**
 * POST /api/jogos/[jogoId]/reabrir
 * Somente Superadmin pode reabrir uma partida cancelada por acidente,
 * restaurando o status anterior, revogando os créditos ainda disponíveis
 * gerados pelo cancelamento e desfazendo estornos automáticos.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, grupo_id, status, aberto_em, motivo_cancelamento, grupos!inner(config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  if (jogo.status !== "cancelado") {
    return jsonErro(
      "Apenas partidas canceladas podem ser reabertas por esta ação.",
      409,
      "status_nao_cancelado",
    );
  }

  // 1. Trava de segurança: bloqueia se algum crédito gerado por este cancelamento já foi usado em outro jogo
  const { data: creditosOrigem, error: erroCred } = await db
    .from("creditos_membros")
    .select("id, status")
    .eq("origem_jogo_id", jogoId);

  if (erroCred) return jsonErro("falha_banco", 500);

  const jaUtilizados = (creditosOrigem ?? []).filter(
    (c) => c.status === "utilizado",
  );
  if (jaUtilizados.length > 0) {
    return jsonErro(
      `Não é possível reabrir: ${jaUtilizados.length} crédito(s) gerado(s) por este cancelamento já foram utilizados em outra partida.`,
      409,
      "creditos_ja_utilizados",
    );
  }

  // 2. Exclui créditos ainda disponíveis criados por este cancelamento
  const idsParaRemover = (creditosOrigem ?? [])
    .filter((c) => c.status === "disponivel")
    .map((c) => c.id);

  let creditosRevogados = 0;
  if (idsParaRemover.length > 0) {
    const { data: removidos } = await db
      .from("creditos_membros")
      .delete()
      .in("id", idsParaRemover)
      .eq("status", "disponivel")
      .select("id");
    creditosRevogados = removidos?.length ?? 0;
  }

  // 3. Reaplica créditos antigos que tinham sido devolvidos ao cancelar esta partida
  const { data: inscricoesAtivas } = await db
    .from("inscricoes")
    .select("id, credito_utilizado_id")
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa");

  const listaAtivas = inscricoesAtivas ?? [];
  let creditosReaplicados = 0;

  for (const insc of listaAtivas) {
    if (!insc.credito_utilizado_id) continue;
    const { data: reaplicado } = await db
      .from("creditos_membros")
      .update({
        status: "utilizado",
        utilizado_jogo_id: jogoId,
        utilizado_inscricao_id: insc.id,
        utilizado_em: new Date().toISOString(),
      })
      .eq("id", insc.credito_utilizado_id)
      .eq("status", "disponivel")
      .select("id")
      .maybeSingle();

    if (reaplicado) {
      creditosReaplicados += 1;
    } else {
      // Crédito já foi consumido em outro jogo; marca inscrição como pendente para evitar furo
      await db
        .from("inscricoes")
        .update({
          credito_utilizado_id: null,
          status_pagamento: "pendente",
        })
        .eq("id", insc.id);
    }
  }

  // 4. Desfaz estornos automáticos gerados pelo cancelamento (convidados ou grupos sem crédito)
  let estornosDesfeitos = 0;
  if (listaAtivas.length > 0) {
    const { data: desfeitos } = await db
      .from("pagamentos")
      .update({
        estornado: false,
        motivo_estorno: null,
      })
      .in(
        "inscricao_id",
        listaAtivas.map((i) => i.id),
      )
      .eq("estornado", true)
      .like("motivo_estorno", "Partida cancelada:%")
      .select("id");
    estornosDesfeitos = desfeitos?.length ?? 0;
  }

  // 5. Restaura o status anterior do jogo (agendado, aberto ou fechado)
  const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const limites = calcularLimitesListaGrupo(grupoRel?.config);
  const novoStatus = !jogo.aberto_em
    ? "agendado"
    : listaAtivas.length >= limites.vagasTotais
      ? "fechado"
      : "aberto";

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({
      status: novoStatus,
      motivo_cancelamento: null,
      cancelado_em: null,
      cancelado_por: null,
    })
    .eq("id", jogoId)
    .eq("status", "cancelado");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.id,
    acao: "partida_reaberta",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: {
      status: "cancelado",
      motivo_cancelamento: jogo.motivo_cancelamento,
    },
    depois: {
      status: novoStatus,
      creditos_revogados: creditosRevogados,
      creditos_reaplicados: creditosReaplicados,
      estornos_desfeitos: estornosDesfeitos,
    },
  });

  await criarAvisoENotificar({
    grupoId: jogo.grupo_id,
    tipo: "partida_reaberta",
    tituloPush: "Partida reaberta",
    texto:
      "✅ O cancelamento foi desfeito pela administração e a lista da partida voltou ao normal.",
    urlPush: `/lista?grupoId=${jogo.grupo_id}`,
  });

  return jsonOk({
    ok: true,
    status: novoStatus,
    creditosRevogados,
    creditosReaplicados,
    estornosDesfeitos,
  });
}
