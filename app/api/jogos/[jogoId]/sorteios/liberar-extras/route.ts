import { LIMITE_SORTEIOS_AUTO_MAXIMO } from "@/src/domain/sorteio/tipos";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { exigirNenhumaPartidaIniciada } from "@/src/server/sorteio";

/**
 * POST /api/jogos/[jogoId]/sorteios/liberar-extras
 * Libera +2 sorteios automáticos extras (passando o limite de 2 para 4) no jogo atual.
 * Permitido para Fiscal, ADM ou Superadmin.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, sorteios_auto_extras_liberados")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error } = jogoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro, permissoesGrupo, travaPartida] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    exigirNenhumaPartidaIniciada(jogoId),
  ]);
  const auth = verificarPermissaoAcaoMembro(
    sessaoRes.dados,
    membro,
    permissoesGrupo,
    "sort.extras_confirmar",
  );
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  if (jogo.sorteios_auto_extras_liberados) {
    return jsonOk({
      ok: true,
      sorteiosAutoExtrasLiberados: true,
      limiteAutomaticos: LIMITE_SORTEIOS_AUTO_MAXIMO,
    });
  }

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ sorteios_auto_extras_liberados: true })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro(
      "Não foi possível liberar os sorteios extras.",
      500,
      "falha_banco",
    );
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "sorteio_extras_liberados",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: { sorteios_auto_extras_liberados: false, limite: 2 },
    depois: {
      sorteios_auto_extras_liberados: true,
      limite: LIMITE_SORTEIOS_AUTO_MAXIMO,
    },
  });

  return jsonOk({
    ok: true,
    sorteiosAutoExtrasLiberados: true,
    limiteAutomaticos: LIMITE_SORTEIOS_AUTO_MAXIMO,
  });
}
