import { extrairNomesTimesJogo, obterNomeTime } from "@/src/domain/coletes";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  type TimeLetra,
} from "@/src/domain/partidas";
import { getDb } from "@/src/server/db";
import { consolidarEstatisticasJogo } from "@/src/server/estatisticas";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";

/**
 * POST /api/jogos/[jogoId]/partidas/encerrar-dia
 * Encerra todas as partidas do dia (incluindo qualquer partida em andamento/pausada).
 * Permitido para ADM, FISCAL e superadmin.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, partidas_encerradas_em, grupos!inner(config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "fiscal");
  if (!auth.ok) return auth.resposta;

  if (jogo.partidas_encerradas_em) {
    return jsonOk({
      ok: true,
      partidas_encerradas_em: jogo.partidas_encerradas_em,
      partidasEncerradasAgora: 0,
    });
  }

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const cfg = extrairConfigPartidas(grupo?.config);
  const agora = new Date();
  const agoraIso = agora.toISOString();

  // Encerra qualquer partida que ainda esteja em andamento ou pausada neste jogo
  const { data: abertas } = await db
    .from("partidas")
    .select("*")
    .eq("jogo_id", jogoId)
    .in("status", ["em_andamento", "pausada"]);

  let partidasEncerradasAgora = 0;

  for (const p of abertas ?? []) {
    const base = Number(p.segundos_acumulados) || 0;
    const limite = Number(p.duracao_segundos) || cfg.tempo_partida_minutos * 60;
    const delta =
      p.status === "em_andamento" && p.retomada_em
        ? Math.max(
            0,
            Math.floor(
              (agora.getTime() - new Date(p.retomada_em).getTime()) / 1000,
            ),
          )
        : 0;
    const segs = Math.min(base + delta, limite);

    const decisao = decidirProximaPartida({
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      golsCasa: Number(p.gols_casa) || 0,
      golsVisitante: Number(p.gols_visitante) || 0,
      timeDefensor: (p.time_defensor as TimeLetra | null) ?? null,
      regraEmpate: cfg.regra_empate,
    });

    const { error: errP } = await db
      .from("partidas")
      .update({
        status: "encerrada",
        segundos_acumulados: segs,
        retomada_em: null,
        encerrada_em: agoraIso,
        vencedor: decisao.vencedor,
        proximo_fora: decisao.quemSai,
      })
      .eq("id", p.id);

    if (!errP) {
      partidasEncerradasAgora += 1;
    }
  }

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ partidas_encerradas_em: agoraIso })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro("Não foi possível encerrar as partidas do dia.", 500);
  }

  await consolidarEstatisticasJogo(jogoId);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "partidas_dia_encerradas",
    entidade: "jogos",
    entidadeId: jogoId,
    depois: {
      partidas_encerradas_em: agoraIso,
      partidas_abertas_finalizadas: partidasEncerradasAgora,
    },
  });

  // Publica o resumo do dia (time campeão / mais vitórias) no mural e notificações
  const { data: todasEncerradas } = await db
    .from("partidas")
    .select("vencedor")
    .eq("jogo_id", jogoId)
    .eq("status", "encerrada");

  const listaEncerradas = todasEncerradas ?? [];
  if (listaEncerradas.length > 0) {
    const vitorias = new Map<TimeLetra, number>();
    for (const item of listaEncerradas) {
      if (item.vencedor === "A" || item.vencedor === "B" || item.vencedor === "C") {
        vitorias.set(item.vencedor, (vitorias.get(item.vencedor) ?? 0) + 1);
      }
    }

    const maxVitorias = Math.max(0, ...vitorias.values());
    const campeoes = (["A", "B", "C"] as TimeLetra[]).filter(
      (t) => (vitorias.get(t) ?? 0) === maxVitorias && maxVitorias > 0,
    );

    const { data: jogoRow } = await db
      .from("jogos")
      .select("nomes_times")
      .eq("id", jogoId)
      .maybeSingle();

    const nomesTimes = extrairNomesTimesJogo(jogoRow?.nomes_times);
    const nomeDoTime = (t: TimeLetra) => obterNomeTime(t, nomesTimes);

    const resumoCampeao =
      campeoes.length === 1
        ? `${nomeDoTime(campeoes[0])} foi o campeão da noite (${maxVitorias} vitória(s))`
        : campeoes.length > 1
          ? `Empate no topo entre ${campeoes.map(nomeDoTime).join(" e ")} (${maxVitorias} vitória(s) cada)`
          : "Dia só de empates equilibrados";

    await criarAvisoENotificar({
      grupoId: jogo.grupo_id,
      tipo: "partidas_resumo",
      tituloPush: "🏆 Fim de jogo! Confira o resultado",
      texto: `🏆 Fim de jogo! ${resumoCampeao} (${listaEncerradas.length} partida(s)).`,
      urlPush: `/partidas?grupoId=${encodeURIComponent(jogo.grupo_id)}`,
      variaveisTemplate: {
        resumo_campeao: resumoCampeao,
        total_partidas: String(listaEncerradas.length),
      },
    });
  }

  return jsonOk({
    ok: true,
    partidas_encerradas_em: agoraIso,
    partidasEncerradasAgora,
  });
}

/**
 * DELETE /api/jogos/[jogoId]/partidas/encerrar-dia
 * Reabre as partidas do dia para permitir iniciar novas partidas.
 * Permitido APENAS para ADM do grupo e superadmin.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, partidas_encerradas_em")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "adm");
  if (!auth.ok) return auth.resposta;

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ partidas_encerradas_em: null })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro("Não foi possível reabrir as partidas do dia.", 500);
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "partidas_dia_reabertas",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: { partidas_encerradas_em: jogo.partidas_encerradas_em },
    depois: { partidas_encerradas_em: null },
  });

  return jsonOk({ ok: true, partidas_encerradas_em: null });
}
