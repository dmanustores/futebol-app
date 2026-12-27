import { after } from "next/server";
import { extrairNomesTimesJogo, obterNomeTime } from "@/src/domain/coletes";
import { ehTimeLetra } from "@/src/domain/sorteio/tipos";
import {
  decidirProximaPartida,
  extrairConfigPartidas,
  type TimeLetra,
} from "@/src/domain/partidas";
import { getDb } from "@/src/server/db";
import { consolidarEstatisticasJogo } from "@/src/server/estatisticas";
import {
  exigirPermissaoAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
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
  try {
    const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select(
      "id, grupo_id, nomes_times, partidas_encerradas_em, grupos!inner(config)",
    )
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [auth, abertasRes] = await Promise.all([
    exigirPermissaoAcao(jogo.grupo_id, "part.operar"),
    db
      .from("partidas")
      .select("*")
      .eq("jogo_id", jogoId)
      .in("status", ["em_andamento", "pausada"]),
  ]);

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
  const abertas = abertasRes.data ?? [];
  let partidasEncerradasAgora = 0;

  if (abertas.length > 0) {
    const resultados = await Promise.all(
      abertas.map((p) => {
        const base = Number(p.segundos_acumulados) || 0;
        const limite =
          Number(p.duracao_segundos) || cfg.tempo_partida_minutos * 60;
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
          quantidadeTimes:
            typeof (grupo?.config as Record<string, unknown> | undefined)?.quantidade_times === "number"
              ? ((grupo?.config as Record<string, unknown>).quantidade_times as number)
              : 3,
        });

        return db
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
      }),
    );
    partidasEncerradasAgora = resultados.filter((r) => !r.error).length;
  }

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ partidas_encerradas_em: agoraIso })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro("Não foi possível encerrar as partidas do dia.", 500);
  }

  const nomesTimes = extrairNomesTimesJogo(jogo.nomes_times);
  const grupoId = jogo.grupo_id;
  const usuarioId = auth.dados.usuario.id;

  // Consolidação de estatísticas, auditoria, mural, Web Push e WhatsApp rodam em segundo plano
  after(async () => {
    const [, , encerradasRes] = await Promise.all([
      consolidarEstatisticasJogo(jogoId),
      registrarLog({
        grupoId,
        usuarioId,
        acao: "partidas_dia_encerradas",
        entidade: "jogos",
        entidadeId: jogoId,
        depois: {
          partidas_encerradas_em: agoraIso,
          partidas_abertas_finalizadas: partidasEncerradasAgora,
        },
      }),
      db
        .from("partidas")
        .select("vencedor")
        .eq("jogo_id", jogoId)
        .eq("status", "encerrada"),
    ]);

    const listaEncerradas = encerradasRes.data ?? [];
    if (listaEncerradas.length > 0) {
      const vitorias = new Map<TimeLetra, number>();
      for (const item of listaEncerradas) {
        if (typeof item.vencedor === "string" && ehTimeLetra(item.vencedor)) {
          vitorias.set(item.vencedor, (vitorias.get(item.vencedor) ?? 0) + 1);
        }
      }

      const maxVitorias = Math.max(0, ...vitorias.values());
      const campeoes = (["A", "B", "C", "D"] as TimeLetra[]).filter(
        (t) => (vitorias.get(t) ?? 0) === maxVitorias && maxVitorias > 0,
      );

      const nomeDoTime = (t: TimeLetra) => obterNomeTime(t, nomesTimes);

      const resumoCampeao =
        campeoes.length === 1
          ? `${nomeDoTime(campeoes[0])} foi o campeão da noite (${maxVitorias} vitória(s))`
          : campeoes.length > 1
            ? `Empate no topo entre ${campeoes.map(nomeDoTime).join(" e ")} (${maxVitorias} vitória(s) cada)`
            : "Dia só de empates equilibrados";

      await criarAvisoENotificar({
        grupoId,
        tipo: "partidas_resumo",
        tituloPush: "🏆 Fim de jogo! Confira o resultado",
        texto: `🏆 Fim de jogo! ${resumoCampeao} (${listaEncerradas.length} partida(s)).`,
        urlPush: `/partidas?grupoId=${encodeURIComponent(grupoId)}`,
        variaveisTemplate: {
          resumo_campeao: resumoCampeao,
          total_partidas: String(listaEncerradas.length),
        },
      });
    }
  });

  return jsonOk({
    ok: true,
    partidas_encerradas_em: agoraIso,
    partidasEncerradasAgora,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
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
  try {
    const { jogoId } = await context.params;
  const db = getDb();

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, partidas_encerradas_em")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "part.operar");
  if (!auth.ok) return auth.resposta;

  const { error: erroUpdate } = await db
    .from("jogos")
    .update({ partidas_encerradas_em: null })
    .eq("id", jogoId);

  if (erroUpdate) {
    return jsonErro("Não foi possível reabrir as partidas do dia.", 500);
  }

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: "partidas_dia_reabertas",
      entidade: "jogos",
      entidadeId: jogoId,
      antes: { partidas_encerradas_em: jogo.partidas_encerradas_em },
      depois: { partidas_encerradas_em: null },
    });
  });

  return jsonOk({ ok: true, partidas_encerradas_em: null });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
