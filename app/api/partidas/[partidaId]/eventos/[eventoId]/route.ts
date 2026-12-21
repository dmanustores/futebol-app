import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ partidaId: string; eventoId: string }> },
) {
  try {
    const { partidaId, eventoId } = await context.params;
  const db = getDb();

  const { data: partida, error } = await db
    .from("partidas")
    .select("id, time_casa, time_visitante, status, jogos!inner(grupo_id)")
    .eq("id", partidaId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!partida) return jsonErro("partida_nao_encontrada", 404);
  if (partida.status === "encerrada") {
    return jsonErro("A partida já está encerrada.", 409, "ja_encerrada");
  }

  const jogo = Array.isArray(partida.jogos) ? partida.jogos[0] : partida.jogos;
  const auth = await exigirPermissaoAcao(jogo.grupo_id, "part.operar");
  if (!auth.ok) return auth.resposta;

  const { error: erroDelete } = await db
    .from("partida_eventos")
    .delete()
    .eq("id", eventoId)
    .eq("partida_id", partidaId);

  if (erroDelete) return jsonErro("falha_banco", 500);

  // Recalcula placar a partir dos eventos restantes
  const { data: restantes, error: erroRestantes } = await db
    .from("partida_eventos")
    .select("time_beneficiado")
    .eq("partida_id", partidaId);

  if (erroRestantes) return jsonErro("falha_banco", 500);

  const golsCasa = (restantes ?? []).filter(
    (r) => r.time_beneficiado === partida.time_casa,
  ).length;
  const golsVis = (restantes ?? []).filter(
    (r) => r.time_beneficiado === partida.time_visitante,
  ).length;

  const { error: erroUpdate } = await db
    .from("partidas")
    .update({ gols_casa: golsCasa, gols_visitante: golsVis })
    .eq("id", partidaId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "partida_gol_removido",
    entidade: "partida_eventos",
    entidadeId: eventoId,
    depois: { partida_id: partidaId, placar: `${golsCasa}x${golsVis}` },
  });

  return jsonOk({ ok: true, gols_casa: golsCasa, gols_visitante: golsVis });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
