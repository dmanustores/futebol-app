import "server-only";
import {
  calcularEstatisticasRodadaJogo,
  extrairDataJogoLocal,
  type AlocacaoRodadaEntrada,
  type EventoRodadaEntrada,
  type ModoRankingJogo,
  type PartidaRodadaEntrada,
  type TitularSemAlocacaoEntrada,
} from "@/src/domain/estatisticas";
import type { SlotAlocacaoTime, TimeLetra } from "@/src/domain/partidas";
import { getDb } from "@/src/server/db";

export interface ResultadoConsolidacaoJogo {
  ok: boolean;
  registrosGravados: number;
  dataJogo?: string;
  motivo?: string;
}

/**
 * Consolida de forma idempotente as estatísticas individuais de um jogo em `estatisticas_rodada`.
 * Se o dia for reaberto e encerrado novamente, recalcula e atualiza os registros sem duplicar.
 */
export async function consolidarEstatisticasJogo(
  jogoId: string,
): Promise<ResultadoConsolidacaoJogo> {
  try {
    const db = getDb();

    const { data: jogo, error: errJogo } = await db
      .from("jogos")
      .select("id, grupo_id, data_hora, status, ranking_modo, grupos!inner(fuso)")
      .eq("id", jogoId)
      .maybeSingle();

    if (errJogo || !jogo) {
      return { ok: false, registrosGravados: 0, motivo: "jogo_nao_encontrado" };
    }

    if (jogo.status === "cancelado") {
      return { ok: true, registrosGravados: 0, motivo: "jogo_cancelado" };
    }

    const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
    const fuso = (grupo?.fuso as string | null) || "America/Sao_Paulo";
    const dataJogo = extrairDataJogoLocal(jogo.data_hora as string, fuso);

    const [inscricoesRes, sorteiosRes, partidasRes] = await Promise.all([
      db
        .from("inscricoes")
        .select("id, membro_id, tipo, posicao")
        .eq("jogo_id", jogoId)
        .eq("situacao", "ativa"),
      db
        .from("sorteios")
        .select("id, versao")
        .eq("jogo_id", jogoId)
        .in("status", ["confirmado", "desatualizado"])
        .order("versao", { ascending: false })
        .limit(1),
      db
        .from("partidas")
        .select(
          "id, time_casa, time_visitante, gols_casa, gols_visitante, vencedor, goleiro_casa_inscricao_id, goleiro_visitante_inscricao_id",
        )
        .eq("jogo_id", jogoId)
        .eq("status", "encerrada"),
    ]);

    if (inscricoesRes.error || sorteiosRes.error || partidasRes.error) {
      return { ok: false, registrosGravados: 0, motivo: "falha_leitura_jogo" };
    }

    const inscricoes = inscricoesRes.data ?? [];
    const inscricaoParaMembro = new Map<string, string | null>();
    for (const insc of inscricoes) {
      inscricaoParaMembro.set(
        insc.id as string,
        (insc.membro_id as string | null) ?? null,
      );
    }

    const melhorSorteioId = sorteiosRes.data?.[0]?.id as string | undefined;
    const partidas = partidasRes.data ?? [];
    const partidaIds = partidas.map((p) => p.id as string);

    const [alocacoesRes, eventosRes] = await Promise.all([
      melhorSorteioId
        ? db
            .from("sorteio_alocacoes")
            .select("inscricao_id, time, papel")
            .eq("sorteio_id", melhorSorteioId)
        : Promise.resolve({ data: [], error: null }),
      partidaIds.length > 0
        ? db
            .from("partida_eventos")
            .select("tipo, time_beneficiado, autor_inscricao_id, assistencia_inscricao_id")
            .in("partida_id", partidaIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (alocacoesRes.error || eventosRes.error) {
      return { ok: false, registrosGravados: 0, motivo: "falha_leitura_detalhes" };
    }

    const alocacoes: AlocacaoRodadaEntrada[] = (alocacoesRes.data ?? []).map(
      (a) => ({
        inscricaoId: a.inscricao_id as string,
        membroId: inscricaoParaMembro.get(a.inscricao_id as string) ?? null,
        time: a.time as SlotAlocacaoTime,
        papel: a.papel === "goleiro" ? "goleiro" : "linha",
      }),
    );

    const titularesSemAlocacao: TitularSemAlocacaoEntrada[] = inscricoes
      .filter((i) => i.tipo === "titular")
      .map((i) => ({
        inscricaoId: i.id as string,
        membroId: (i.membro_id as string | null) ?? null,
        posicao: i.posicao === "goleiro" ? "goleiro" : "linha",
      }));

    const partidasEncerradas: PartidaRodadaEntrada[] = partidas.map((p) => ({
      timeCasa: p.time_casa as TimeLetra,
      timeVisitante: p.time_visitante as TimeLetra,
      golsCasa: Number(p.gols_casa) || 0,
      golsVisitante: Number(p.gols_visitante) || 0,
      vencedor: (p.vencedor as TimeLetra | "empate" | null) ?? null,
      goleiroCasaInscricaoId:
        (p.goleiro_casa_inscricao_id as string | null) ?? null,
      goleiroVisitanteInscricaoId:
        (p.goleiro_visitante_inscricao_id as string | null) ?? null,
    }));

    const eventos: EventoRodadaEntrada[] = (eventosRes.data ?? []).map((e) => ({
      tipo: e.tipo as "gol" | "gol_contra",
      timeBeneficiado: (e.time_beneficiado as TimeLetra | null) ?? null,
      autorInscricaoId: (e.autor_inscricao_id as string | null) ?? null,
      assistenciaInscricaoId:
        (e.assistencia_inscricao_id as string | null) ?? null,
    }));

    const rankingModo: ModoRankingJogo =
      jogo.ranking_modo === "anulado" || jogo.ranking_modo === "apenas_presenca"
        ? jogo.ranking_modo
        : "normal";

    const linhas = calcularEstatisticasRodadaJogo({
      alocacoes,
      titularesSemAlocacao,
      partidasEncerradas,
      eventos,
      rankingModo,
    });

    // Remove eventuais membros que saíram após uma reabertura e reencerramento do dia
    const membrosAtuaisIds = new Set(linhas.map((l) => l.membroId));
    const { data: existentes } = await db
      .from("estatisticas_rodada")
      .select("membro_id")
      .eq("grupo_id", jogo.grupo_id)
      .eq("data_jogo", dataJogo);

    const obsoletos = (existentes ?? [])
      .map((e) => e.membro_id as string)
      .filter((mId) => !membrosAtuaisIds.has(mId));

    if (obsoletos.length > 0) {
      await db
        .from("estatisticas_rodada")
        .delete()
        .eq("grupo_id", jogo.grupo_id)
        .eq("data_jogo", dataJogo)
        .in("membro_id", obsoletos);
    }

    if (linhas.length === 0) {
      return { ok: true, registrosGravados: 0, dataJogo };
    }

    const agoraIso = new Date().toISOString();
    const payload = linhas.map((l) => ({
      grupo_id: jogo.grupo_id as string,
      membro_id: l.membroId,
      data_jogo: dataJogo,
      papel: l.papel,
      partidas: l.partidas,
      vitorias: l.vitorias,
      empates: l.empates,
      derrotas: l.derrotas,
      gols: l.gols,
      assistencias: l.assistencias,
      gols_sofridos: l.golsSofridos,
      atualizado_em: agoraIso,
    }));

    const { error: errUpsert } = await db
      .from("estatisticas_rodada")
      .upsert(payload, { onConflict: "membro_id,data_jogo" });

    if (errUpsert) {
      return { ok: false, registrosGravados: 0, dataJogo, motivo: errUpsert.message };
    }

    return { ok: true, registrosGravados: payload.length, dataJogo };
  } catch (err) {
    return {
      ok: false,
      registrosGravados: 0,
      motivo: err instanceof Error ? err.message : "erro_desconhecido",
    };
  }
}
