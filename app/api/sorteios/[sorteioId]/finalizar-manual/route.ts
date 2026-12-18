import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  avaliarSorteioCompleto,
  exigirNenhumaPartidaIniciada,
  montarResumoTimesParaLog,
} from "@/src/server/sorteio";

/**
 * POST /api/sorteios/[sorteioId]/finalizar-manual
 * Marca a montagem manual como finalizada para aparecer como card único "Time Montagem Manual" na tela /times,
 * substituindo eventuais rascunhos manuais anteriores não confirmados.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ sorteioId: string }> },
) {
  const { sorteioId } = await context.params;
  const db = getDb();

  const { data: sorteio, error } = await db
    .from("sorteios")
    .select("id, jogo_id, tipo, status, versao, jogos!inner(grupo_id)")
    .eq("id", sorteioId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!sorteio) return jsonErro("sorteio_nao_encontrado", 404);

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const [auth, travaPartida] = await Promise.all([
    exigirPermissaoAcao(jogo.grupo_id, "sorteio.gerenciar"),
    exigirNenhumaPartidaIniciada(sorteio.jogo_id),
  ]);
  if (!auth.ok) return auth.resposta;
  if (!travaPartida.ok) return travaPartida.resposta;

  if (sorteio.tipo !== "manual") {
    return jsonErro(
      "Apenas sorteios manuais podem ser finalizados por esta rota.",
      409,
      "tipo_invalido",
    );
  }

  // Substitui eventuais edições manuais anteriores não confirmadas para manter no máximo 1 card manual na lista
  await db
    .from("sorteios")
    .update({ status: "substituido", manual_finalizado: false })
    .eq("jogo_id", sorteio.jogo_id)
    .eq("tipo", "manual")
    .neq("id", sorteioId)
    .in("status", ["rascunho"]);

  const { error: erroUpdate } = await db
    .from("sorteios")
    .update({ manual_finalizado: true })
    .eq("id", sorteioId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  const avaliacao = await avaliarSorteioCompleto(sorteioId);
  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "sorteio_manual_finalizado",
    entidade: "sorteios",
    entidadeId: sorteioId,
    depois: {
      versao: sorteio.versao,
      manual_finalizado: true,
      ...(avaliacao ? { times: montarResumoTimesParaLog(avaliacao.alocacoes) } : {}),
    },
  });

  return jsonOk({ ok: true, sorteioId });
}
