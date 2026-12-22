import type { TimeLetra } from "./partidas.ts";
import { obterPartesNoFuso } from "./tempo.ts";

export type ModoRankingJogo = "normal" | "anulado" | "apenas_presenca";

export interface AlocacaoRodadaEntrada {
  inscricaoId: string;
  membroId: string | null;
  time: TimeLetra | "FIXO";
  papel: "linha" | "goleiro";
}

export interface TitularSemAlocacaoEntrada {
  inscricaoId: string;
  membroId: string | null;
  posicao: "linha" | "goleiro";
}

export interface PartidaRodadaEntrada {
  timeCasa: TimeLetra;
  timeVisitante: TimeLetra;
  golsCasa: number;
  golsVisitante: number;
  vencedor: TimeLetra | "empate" | null;
  goleiroCasaInscricaoId?: string | null;
  goleiroVisitanteInscricaoId?: string | null;
}

export interface EventoRodadaEntrada {
  tipo: "gol" | "gol_contra";
  timeBeneficiado?: TimeLetra | null;
  autorInscricaoId: string | null;
  assistenciaInscricaoId: string | null;
}

export interface EstatisticaRodadaMembro {
  membroId: string;
  papel: "linha" | "goleiro";
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  golsSofridos: number;
}

/** Extrai a data civil (YYYY-MM-DD) de uma data UTC no fuso informado. */
export function extrairDataJogoLocal(
  dataHoraIso: string | Date,
  fuso = "America/Sao_Paulo",
): string {
  const dt = dataHoraIso instanceof Date ? dataHoraIso : new Date(dataHoraIso);
  const p = obterPartesNoFuso(dt, fuso);
  const mes = String(p.mes).padStart(2, "0");
  const dia = String(p.dia).padStart(2, "0");
  return `${p.ano}-${mes}-${dia}`;
}

/**
 * Calcula as estatísticas individuais de cada membro em uma rodada encerrada.
 * Convidados (`membroId === null`) são ignorados.
 */
export function calcularEstatisticasRodadaJogo(params: {
  alocacoes: AlocacaoRodadaEntrada[];
  titularesSemAlocacao?: TitularSemAlocacaoEntrada[];
  partidasEncerradas: PartidaRodadaEntrada[];
  eventos: EventoRodadaEntrada[];
  rankingModo?: ModoRankingJogo;
}): EstatisticaRodadaMembro[] {
  const rankingModo = params.rankingModo ?? "normal";
  if (rankingModo === "anulado") {
    return [];
  }

  if (rankingModo === "apenas_presenca") {
    const presencaMap = new Map<string, EstatisticaRodadaMembro>();
    for (const aloc of params.alocacoes) {
      if (!aloc.membroId || presencaMap.has(aloc.membroId)) continue;
      presencaMap.set(aloc.membroId, {
        membroId: aloc.membroId,
        papel: aloc.papel,
        partidas: 0,
        vitorias: 0,
        empates: 0,
        derrotas: 0,
        gols: 0,
        assistencias: 0,
        golsSofridos: 0,
      });
    }
    for (const t of params.titularesSemAlocacao ?? []) {
      if (!t.membroId || presencaMap.has(t.membroId)) continue;
      presencaMap.set(t.membroId, {
        membroId: t.membroId,
        papel: t.posicao,
        partidas: 0,
        vitorias: 0,
        empates: 0,
        derrotas: 0,
        gols: 0,
        assistencias: 0,
        golsSofridos: 0,
      });
    }
    return Array.from(presencaMap.values());
  }

  const timePorInscricao = new Map<string, TimeLetra | "FIXO">(
    params.alocacoes.map((a) => [a.inscricaoId, a.time]),
  );
  const ehEmprestadoNoEvento = (
    inscricaoId: string | null,
    timeBeneficiado?: TimeLetra | null,
  ) => {
    if (!inscricaoId || !timeBeneficiado) return false;
    const timeOriginal = timePorInscricao.get(inscricaoId);
    return Boolean(
      timeOriginal && timeOriginal !== "FIXO" && timeOriginal !== timeBeneficiado,
    );
  };

  const golsPorInscricao = new Map<string, number>();
  const assistenciasPorInscricao = new Map<string, number>();

  for (const ev of params.eventos) {
    if (
      ev.tipo === "gol" &&
      ev.autorInscricaoId &&
      !ehEmprestadoNoEvento(ev.autorInscricaoId, ev.timeBeneficiado)
    ) {
      golsPorInscricao.set(
        ev.autorInscricaoId,
        (golsPorInscricao.get(ev.autorInscricaoId) ?? 0) + 1,
      );
    }
    if (
      ev.assistenciaInscricaoId &&
      !ehEmprestadoNoEvento(ev.assistenciaInscricaoId, ev.timeBeneficiado)
    ) {
      assistenciasPorInscricao.set(
        ev.assistenciaInscricaoId,
        (assistenciasPorInscricao.get(ev.assistenciaInscricaoId) ?? 0) + 1,
      );
    }
  }

  const resultadoPorMembro = new Map<string, EstatisticaRodadaMembro>();

  for (const aloc of params.alocacoes) {
    if (!aloc.membroId) continue;

    let partidas = 0;
    let vitorias = 0;
    let empates = 0;
    let derrotas = 0;
    let golsSofridos = 0;

    for (const p of params.partidasEncerradas) {
      if (aloc.time === "FIXO") {
        const ehCasa = p.goleiroCasaInscricaoId === aloc.inscricaoId;
        const ehVisitante = p.goleiroVisitanteInscricaoId === aloc.inscricaoId;
        if (!ehCasa && !ehVisitante) continue;
        const timeDefendido = ehCasa ? p.timeCasa : p.timeVisitante;
        partidas += 1;
        if (p.vencedor === timeDefendido) {
          vitorias += 1;
        } else if (p.vencedor === "empate") {
          empates += 1;
        } else if (p.vencedor) {
          derrotas += 1;
        }
        const sofridosNaPartida = ehCasa ? p.golsVisitante : p.golsCasa;
        golsSofridos += Math.max(0, Number(sofridosNaPartida) || 0);
        continue;
      }

      if (p.timeCasa !== aloc.time && p.timeVisitante !== aloc.time) continue;

      partidas += 1;
      if (p.vencedor === aloc.time) {
        vitorias += 1;
      } else if (p.vencedor === "empate") {
        empates += 1;
      } else if (p.vencedor) {
        derrotas += 1;
      }

      if (aloc.papel === "goleiro") {
        const sofridosNaPartida =
          p.timeCasa === aloc.time ? p.golsVisitante : p.golsCasa;
        golsSofridos += Math.max(0, Number(sofridosNaPartida) || 0);
      }
    }

    const gols = golsPorInscricao.get(aloc.inscricaoId) ?? 0;
    const assistencias = assistenciasPorInscricao.get(aloc.inscricaoId) ?? 0;

    resultadoPorMembro.set(aloc.membroId, {
      membroId: aloc.membroId,
      papel: aloc.papel,
      partidas,
      vitorias,
      empates,
      derrotas,
      gols,
      assistencias,
      golsSofridos,
    });
  }

  for (const tit of params.titularesSemAlocacao ?? []) {
    if (!tit.membroId || resultadoPorMembro.has(tit.membroId)) continue;
    resultadoPorMembro.set(tit.membroId, {
      membroId: tit.membroId,
      papel: tit.posicao,
      partidas: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      gols: golsPorInscricao.get(tit.inscricaoId) ?? 0,
      assistencias: assistenciasPorInscricao.get(tit.inscricaoId) ?? 0,
      golsSofridos: 0,
    });
  }

  return Array.from(resultadoPorMembro.values());
}
