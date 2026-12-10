import type { TimeLetra } from "@/src/domain/partidas";

export interface FormaRecenteRodada {
  dataJogo: string;
  papel: "linha" | "goleiro";
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  golsSofridos: number;
}

export interface PosicoesTemporada {
  rodadas: number | null;
  gols: number | null;
  assistencias: number | null;
  vitorias: number | null;
}

export interface EstatisticasTemporada {
  ano: number;
  apelido: string;
  posicao: "linha" | "goleiro";
  grupoId?: string | null;
  grupoNome: string | null;
  rodadas: number;
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  aproveitamento: number;
  participacoesGol: number;
  numeroCamisa?: number | null;
  posicoes?: PosicoesTemporada;
  formaRecente?: FormaRecenteRodada[];
}

export interface AlocacaoSimples {
  jogoId: string;
  time: TimeLetra;
}

export interface PartidaSimples {
  jogoId: string;
  timeCasa: TimeLetra;
  timeVisitante: TimeLetra;
  vencedor: TimeLetra | "empate" | null;
}

export function calcularResumoTemporada(params: {
  ano: number;
  apelido: string;
  posicao: "linha" | "goleiro";
  grupoNome: string | null;
  jogosIdsParticipados: string[];
  alocacoesPorJogo: Map<string, TimeLetra>;
  partidasEncerradas: PartidaSimples[];
  gols: number;
  assistencias: number;
}): EstatisticasTemporada {
  const jogosUnicos = new Set(params.jogosIdsParticipados);
  let partidas = 0;
  let vitorias = 0;
  let empates = 0;
  let derrotas = 0;

  for (const p of params.partidasEncerradas) {
    const meuTime = params.alocacoesPorJogo.get(p.jogoId);
    if (!meuTime) continue;
    if (p.timeCasa !== meuTime && p.timeVisitante !== meuTime) continue;

    partidas += 1;
    if (p.vencedor === meuTime) {
      vitorias += 1;
    } else if (p.vencedor === "empate") {
      empates += 1;
    } else if (p.vencedor) {
      derrotas += 1;
    }
  }

  const aproveitamento =
    partidas > 0
      ? Math.round(((vitorias * 3 + empates) / (partidas * 3)) * 100)
      : 0;

  return {
    ano: params.ano,
    apelido: params.apelido,
    posicao: params.posicao,
    grupoNome: params.grupoNome,
    rodadas: jogosUnicos.size,
    partidas,
    vitorias,
    empates,
    derrotas,
    gols: params.gols,
    assistencias: params.assistencias,
    aproveitamento,
    participacoesGol: params.gols + params.assistencias,
  };
}

export function gerarTextoCartaWhatsapp(
  nomeUsuario: string,
  stats: EstatisticasTemporada,
): string {
  const posTexto = stats.posicao === "goleiro" ? "Goleiro" : "Linha";
  const grupoLinha = stats.grupoNome ? `\n🏟️ Grupo: ${stats.grupoNome}` : "";
  return [
    `⚽ *Peneira FC — Temporada ${stats.ano}*`,
    `👤 *${stats.apelido || nomeUsuario}* (${posTexto})${grupoLinha}`,
    "",
    `📅 Rodadas: *${stats.rodadas}*`,
    `⏱️ Partidas: *${stats.partidas}*`,
    `⚽ Gols: *${stats.gols}*`,
    `🎯 Assistências: *${stats.assistencias}*`,
    `🏆 Vitórias: *${stats.vitorias}* (${stats.aproveitamento}% aprov.)`,
  ].join("\n");
}

export interface LinhaRankingTemporada {
  membroId: string;
  apelido: string;
  posicao: "linha" | "goleiro";
  rodadas: number;
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  participacoesGol: number;
  aproveitamento: number;
}

export interface EventoRankingSimples {
  tipo: "gol" | "gol_contra";
  autorMembroId: string | null;
  assistenciaMembroId: string | null;
}

export function calcularRankingTemporadaGrupo(params: {
  membros: Array<{ id: string; apelido: string; posicao: "linha" | "goleiro" }>;
  jogosPorMembro: Map<string, Set<string>>;
  alocacoesPorMembroJogo: Map<string, Map<string, TimeLetra>>;
  partidasEncerradas: PartidaSimples[];
  eventos: EventoRankingSimples[];
}): LinhaRankingTemporada[] {
  const golsPorMembro = new Map<string, number>();
  const assistenciasPorMembro = new Map<string, number>();

  for (const ev of params.eventos) {
    if (ev.tipo === "gol" && ev.autorMembroId) {
      golsPorMembro.set(
        ev.autorMembroId,
        (golsPorMembro.get(ev.autorMembroId) ?? 0) + 1,
      );
    }
    if (ev.assistenciaMembroId) {
      assistenciasPorMembro.set(
        ev.assistenciaMembroId,
        (assistenciasPorMembro.get(ev.assistenciaMembroId) ?? 0) + 1,
      );
    }
  }

  const linhas: LinhaRankingTemporada[] = [];

  for (const m of params.membros) {
    const jogosSet = params.jogosPorMembro.get(m.id) ?? new Set<string>();
    const alocJogo =
      params.alocacoesPorMembroJogo.get(m.id) ?? new Map<string, TimeLetra>();

    let partidas = 0;
    let vitorias = 0;
    let empates = 0;
    let derrotas = 0;

    for (const p of params.partidasEncerradas) {
      const meuTime = alocJogo.get(p.jogoId);
      if (!meuTime) continue;
      if (p.timeCasa !== meuTime && p.timeVisitante !== meuTime) continue;

      partidas += 1;
      if (p.vencedor === meuTime) vitorias += 1;
      else if (p.vencedor === "empate") empates += 1;
      else if (p.vencedor) derrotas += 1;
    }

    const gols = golsPorMembro.get(m.id) ?? 0;
    const assistencias = assistenciasPorMembro.get(m.id) ?? 0;
    const rodadas = jogosSet.size;

    // Só inclui no ranking quem já participou de pelo menos 1 rodada ou teve gol/assistência/partida
    if (rodadas === 0 && partidas === 0 && gols === 0 && assistencias === 0) {
      continue;
    }

    const aproveitamento =
      partidas > 0
        ? Math.round(((vitorias * 3 + empates) / (partidas * 3)) * 100)
        : 0;

    linhas.push({
      membroId: m.id,
      apelido: m.apelido,
      posicao: m.posicao,
      rodadas,
      partidas,
      vitorias,
      empates,
      derrotas,
      gols,
      assistencias,
      participacoesGol: gols + assistencias,
      aproveitamento,
    });
  }

  return linhas.sort(
    (a, b) =>
      b.gols - a.gols ||
      b.assistencias - a.assistencias ||
      b.vitorias - a.vitorias ||
      b.rodadas - a.rodadas ||
      a.apelido.localeCompare(b.apelido, "pt-BR"),
  );
}
