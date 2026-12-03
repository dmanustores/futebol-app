import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeJogadorCancelar } from "@/src/domain/inscricao";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { executarPromocoesERemocoesJogo } from "@/src/server/promocao";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";

/**
 * DELETE /api/jogos/[jogoId]/inscricoes/[inscricaoId]
 * - ADM ou superadmin pode remover qualquer inscrição ativa.
 * - O membro que convidou pode cancelar seu próprio convidado antes do prazo padrão.
 * Dispara promoção de suplente automaticamente se ainda estiver dentro do horário.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ jogoId: string; inscricaoId: string }> },
) {
  const { jogoId, inscricaoId } = await context.params;
  const db = getDb();

  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status, grupos!inner(fuso, config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "membro");
  if (!auth.ok) return auth.resposta;

  const { data: inscricao, error: erroBusca } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, convidado_nome, convidado_por_membro_id, tipo, ordem, situacao",
    )
    .eq("id", inscricaoId)
    .eq("jogo_id", jogoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!inscricao || inscricao.situacao !== "ativa") {
    return jsonErro(
      "Inscrição ativa não encontrada.",
      404,
      "inscricao_nao_encontrada",
    );
  }

  const ehAdm =
    auth.dados.usuario.is_superadmin || Boolean(auth.dados.membro?.papel_adm);
  const ehMeuConvidado =
    Boolean(inscricao.eh_convidado) &&
    Boolean(auth.dados.membro?.id) &&
    inscricao.convidado_por_membro_id === auth.dados.membro?.id;

  if (!ehAdm && !ehMeuConvidado) {
    return jsonErro("sem_permissao", 403);
  }

  if (!ehAdm && ehMeuConvidado) {
    const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
    const fuso = grupoRel?.fuso || "America/Sao_Paulo";
    const rodada = calcularRodadaAtual(
      new Date(jogo.data_hora),
      grupoRel?.config,
      fuso,
    );
    if (!podeJogadorCancelar(new Date(), rodada.dataHoraPrazoPagamento)) {
      return jsonErro(
        "Prazo de cancelamento encerrado. Solicite ao ADM.",
        409,
        "prazo_cancelamento_encerrado",
      );
    }
  }

  const novaSituacao = ehAdm ? "removida_adm" : "cancelada";
  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ situacao: novaSituacao })
    .eq("id", inscricaoId)
    .eq("situacao", "ativa");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: ehAdm ? "inscricao_removida_adm" : "convidado_cancelado",
    entidade: "inscricoes",
    entidadeId: inscricaoId,
    antes: {
      situacao: "ativa",
      tipo: inscricao.tipo,
      membro_id: inscricao.membro_id,
      eh_convidado: inscricao.eh_convidado,
      convidado_nome: inscricao.convidado_nome,
    },
    depois: { situacao: novaSituacao },
  });

  let promovidos = 0;
  if (inscricao.tipo === "titular") {
    const resumo = await executarPromocoesERemocoesJogo(jogoId, new Date());
    promovidos = resumo.promovidos;
    await marcarSorteioDesatualizadoSeConfirmado(
      jogoId,
      jogo.grupo_id,
      auth.dados.usuario.id,
    );
  }

  return jsonOk({ ok: true, promovidos });
}
