import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { executarPromocoesERemocoesJogo } from "@/src/server/promocao";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";

/**
 * DELETE /api/jogos/[jogoId]/inscricoes/[inscricaoId]
 * PRD 7: Somente ADM ou superadmin remove a inscrição de outra pessoa.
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
    .select("id, grupo_id, status")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "adm");
  if (!auth.ok) return auth.resposta;

  const { data: inscricao, error: erroBusca } = await db
    .from("inscricoes")
    .select("id, membro_id, tipo, ordem, situacao")
    .eq("id", inscricaoId)
    .eq("jogo_id", jogoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!inscricao || inscricao.situacao !== "ativa") {
    return jsonErro("Inscrição ativa não encontrada.", 404, "inscricao_nao_encontrada");
  }

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ situacao: "removida_adm" })
    .eq("id", inscricaoId)
    .eq("situacao", "ativa");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "inscricao_removida_adm",
    entidade: "inscricoes",
    entidadeId: inscricaoId,
    antes: { situacao: "ativa", tipo: inscricao.tipo, membro_id: inscricao.membro_id },
    depois: { situacao: "removida_adm" },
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
