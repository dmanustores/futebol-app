import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeJogadorCancelar } from "@/src/domain/inscricao";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  executarPromocoesERemocoesJogo,
  reabrirListaSeHouverVaga,
} from "@/src/server/promocao";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";

/**
 * DELETE /api/jogos/[jogoId]/inscricoes/minha
 * PRD 7: O próprio jogador pode cancelar até segunda às 16:00.
 * Ao cancelar um titular, o primeiro suplente sobe automaticamente.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  const membro = auth.dados.membro;
  if (!membro) {
    return jsonErro("membro_nao_encontrado", 404);
  }

  if (!["aberto", "fechado"].includes(jogo.status)) {
    return jsonErro(
      "Não é possível cancelar inscrição neste momento.",
      409,
      "jogo_nao_permite_cancelamento",
    );
  }

  const { data: grupo } = await db
    .from("grupos")
    .select("fuso, config")
    .eq("id", jogo.grupo_id)
    .single();

  const agora = new Date();
  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    grupo?.fuso || "America/Sao_Paulo",
  );

  if (!podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento)) {
    return jsonErro(
      "O prazo para cancelar por conta própria encerrou. Fale com o ADM do grupo.",
      403,
      "prazo_cancelamento_encerrado",
    );
  }

  const { data: inscricao, error: erroBusca } = await db
    .from("inscricoes")
    .select("id, tipo, ordem, situacao, credito_utilizado_id")
    .eq("jogo_id", jogoId)
    .eq("membro_id", membro.id)
    .eq("situacao", "ativa")
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!inscricao) {
    return jsonErro("Você não possui inscrição ativa neste jogo.", 404, "nao_inscrito");
  }

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ situacao: "cancelada" })
    .eq("id", inscricao.id)
    .eq("situacao", "ativa");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  if (inscricao.credito_utilizado_id) {
    await db
      .from("creditos_membros")
      .update({
        status: "disponivel",
        utilizado_jogo_id: null,
        utilizado_inscricao_id: null,
        utilizado_em: null,
      })
      .eq("id", inscricao.credito_utilizado_id)
      .eq("status", "utilizado");
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "inscricao_cancelada",
    entidade: "inscricoes",
    entidadeId: inscricao.id,
    antes: { situacao: "ativa", tipo: inscricao.tipo },
    depois: { situacao: "cancelada" },
  });

  // Se era titular, promove automaticamente (conforme regra do grupo) e marca sorteio desatualizado;
  // se a lista estava fechada e abriu vaga, reabre para "aberto".
  let promovidos = 0;
  if (inscricao.tipo === "titular") {
    const resumo = await executarPromocoesERemocoesJogo(jogoId, agora);
    promovidos = resumo.promovidos;
    await marcarSorteioDesatualizadoSeConfirmado(
      jogoId,
      jogo.grupo_id,
      auth.dados.usuario.id,
    );
  } else if (jogo.status === "fechado") {
    const limites = calcularLimitesListaGrupo(grupo?.config);
    await reabrirListaSeHouverVaga(jogoId, limites.vagasTotais);
  }

  return jsonOk({ ok: true, promovidos });
}
