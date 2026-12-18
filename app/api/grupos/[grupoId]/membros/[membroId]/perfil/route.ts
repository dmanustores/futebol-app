import { connection } from "next/server";
import { exigirVisibilidadeJogador, jsonErro, jsonOk } from "@/src/server/guards";
import { obterPerfilColegaGrupo } from "@/src/server/temporada";

/**
 * GET /api/grupos/[grupoId]/membros/[membroId]/perfil
 * Retorna o perfil esportivo público de um colega no grupo para o modal do Ranking.
 * Nunca expõe telefone, estrelas, advertências, pagamento ou faltas.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string; membroId: string }> },
) {
  await connection();
  const { grupoId, membroId } = await context.params;

  const auth = await exigirVisibilidadeJogador(grupoId, "jog.ranking");
  if (!auth.ok) return auth.resposta;

  const resultado = await obterPerfilColegaGrupo(grupoId, membroId);
  if (!resultado.ok) {
    if (resultado.motivo === "oculto") {
      return jsonErro(
        "Este jogador optou por não exibir seu perfil no ranking.",
        403,
        "perfil_oculto",
      );
    }
    return jsonErro("Membro não encontrado neste grupo.", 404, "nao_encontrado");
  }

  return jsonOk({ perfil: resultado.dados });
}
