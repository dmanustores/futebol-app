import { obterPartesNoFuso } from "./tempo.ts";

export type AbaRanking =
  | "gols"
  | "assistencias"
  | "participacoes"
  | "vitorias"
  | "aproveitamento"
  | "presenca"
  | "goleiros";

export type PeriodoRanking =
  | "temporada"
  | "semestre"
  | "mes"
  | "ultima_rodada"
  | "total";

export interface AbaRankingMeta {
  id: AbaRanking;
  label: string;
  unidadeSingular: string;
  unidadePlural: string;
  descricaoFormula: string;
  exigeMinimoTaxa: boolean;
}

export const ABAS_RANKING: AbaRankingMeta[] = [
  {
    id: "gols",
    label: "Artilharia",
    unidadeSingular: "gol",
    unidadePlural: "gols",
    descricaoFormula:
      "Total de gols marcados (exclui gol contra). Desempate: G+A, assistências e rodadas.",
    exigeMinimoTaxa: false,
  },
  {
    id: "assistencias",
    label: "Assistências",
    unidadeSingular: "assist.",
    unidadePlural: "assist.",
    descricaoFormula:
      "Passes diretos para gol no período. Desempate: G+A, gols e rodadas.",
    exigeMinimoTaxa: false,
  },
  {
    id: "participacoes",
    label: "G + A",
    unidadeSingular: "part.",
    unidadePlural: "part.",
    descricaoFormula:
      "Soma de gols + assistências (participações em gol). Desempate: gols, assistências e rodadas.",
    exigeMinimoTaxa: false,
  },
  {
    id: "vitorias",
    label: "Vitórias",
    unidadeSingular: "vit.",
    unidadePlural: "vit.",
    descricaoFormula:
      "Vitórias em partidas encerradas. Desempate: aproveitamento, gols e rodadas.",
    exigeMinimoTaxa: false,
  },
  {
    id: "aproveitamento",
    label: "Aproveit.",
    unidadeSingular: "%",
    unidadePlural: "%",
    descricaoFormula:
      "Pontos ganhos sobre disputados: (3×V + E) / (3×J). Mínimo de 30% das rodadas.",
    exigeMinimoTaxa: true,
  },
  {
    id: "presenca",
    label: "Presença",
    unidadeSingular: "rodada",
    unidadePlural: "rodadas",
    descricaoFormula:
      "Quantidade de rodadas participadas no período. Desempate: partidas e gols.",
    exigeMinimoTaxa: false,
  },
  {
    id: "goleiros",
    label: "Goleiros",
    unidadeSingular: "GS/J",
    unidadePlural: "GS/J",
    descricaoFormula:
      "Menor média de gols sofridos por partida como goleiro. Mínimo de 30% das rodadas.",
    exigeMinimoTaxa: true,
  },
];

export const PERIODOS_RANKING: Array<{ id: PeriodoRanking; label: string }> = [
  { id: "temporada", label: "Temporada" },
  { id: "semestre", label: "6 meses" },
  { id: "mes", label: "Mês" },
  { id: "ultima_rodada", label: "Última rodada" },
  { id: "total", label: "Total" },
];

export interface RegistroRodadaEntrada {
  membroId: string;
  apelido: string;
  posicaoCadastro: "linha" | "goleiro";
  numeroCamisa: number | null;
  dataJogo: string; // YYYY-MM-DD
  papel: "linha" | "goleiro";
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  golsSofridos: number;
  apenasPresenca?: boolean;
}

export interface JogadorRankingAgregado {
  membroId: string;
  apelido: string;
  posicaoCadastro: "linha" | "goleiro";
  numeroCamisa: number | null;
  rodadas: number;
  partidas: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  gols: number;
  assistencias: number;
  participacoesGol: number;
  aproveitamento: number;
  rodadasGoleiro: number;
  partidasGoleiro: number;
  golsSofridos: number;
  mediaGolsSofridos: number;
}

export interface ItemRankingOrdenado extends JogadorRankingAgregado {
  posicaoRanking: number;
  valorPrincipal: number;
  variacaoPosicao: number | null;
}

export function calcularMinimoRodadasTaxa(
  totalRodadasGrupo: number,
  percentualMinimo = 0.3,
): number {
  if (totalRodadasGrupo <= 0) return 1;
  return Math.max(1, Math.ceil(totalRodadasGrupo * percentualMinimo));
}

export function obterDataCortePeriodo(
  periodo: PeriodoRanking,
  agora = new Date(),
  fuso = "America/Sao_Paulo",
): string | null {
  if (periodo === "total" || periodo === "ultima_rodada") {
    return null;
  }
  const p = obterPartesNoFuso(agora, fuso);
  if (periodo === "temporada") {
    return `${p.ano}-01-01`;
  }
  if (periodo === "mes") {
    return `${p.ano}-${String(p.mes).padStart(2, "0")}-01`;
  }
  // semestre: 6 meses atrás a partir da data civil atual
  const dt = new Date(Date.UTC(p.ano, p.mes - 1 - 6, p.dia));
  const ano = dt.getUTCFullYear();
  const mes = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(dt.getUTCDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

export function agruparEstatisticasPorMembro(
  registros: RegistroRodadaEntrada[],
): JogadorRankingAgregado[] {
  const mapa = new Map<
    string,
    {
      membroId: string;
      apelido: string;
      posicaoCadastro: "linha" | "goleiro";
      numeroCamisa: number | null;
      datas: Set<string>;
      datasGoleiro: Set<string>;
      partidas: number;
      vitorias: number;
      empates: number;
      derrotas: number;
      gols: number;
      assistencias: number;
      partidasGoleiro: number;
      golsSofridos: number;
    }
  >();

  for (const r of registros) {
    if (r.partidas <= 0 && !r.apenasPresenca) continue;

    const atual = mapa.get(r.membroId) ?? {
      membroId: r.membroId,
      apelido: r.apelido,
      posicaoCadastro: r.posicaoCadastro,
      numeroCamisa: r.numeroCamisa,
      datas: new Set<string>(),
      datasGoleiro: new Set<string>(),
      partidas: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      gols: 0,
      assistencias: 0,
      partidasGoleiro: 0,
      golsSofridos: 0,
    };

    atual.datas.add(r.dataJogo);
    if (r.partidas > 0) {
      atual.partidas += r.partidas;
      atual.vitorias += r.vitorias;
      atual.empates += r.empates;
      atual.derrotas += r.derrotas;
      atual.gols += r.gols;
      atual.assistencias += r.assistencias;

      if (r.papel === "goleiro") {
        atual.datasGoleiro.add(r.dataJogo);
        atual.partidasGoleiro += r.partidas;
        atual.golsSofridos += r.golsSofridos;
      }
    }

    mapa.set(r.membroId, atual);
  }

  const resultado: JogadorRankingAgregado[] = [];
  for (const item of mapa.values()) {
    const aproveitamento =
      item.partidas > 0
        ? Math.round(((item.vitorias * 3 + item.empates) / (item.partidas * 3)) * 100)
        : 0;
    const mediaGolsSofridos =
      item.partidasGoleiro > 0
        ? Math.round((item.golsSofridos / item.partidasGoleiro) * 100) / 100
        : 0;

    resultado.push({
      membroId: item.membroId,
      apelido: item.apelido,
      posicaoCadastro: item.posicaoCadastro,
      numeroCamisa: item.numeroCamisa,
      rodadas: item.datas.size,
      partidas: item.partidas,
      vitorias: item.vitorias,
      empates: item.empates,
      derrotas: item.derrotas,
      gols: item.gols,
      assistencias: item.assistencias,
      participacoesGol: item.gols + item.assistencias,
      aproveitamento,
      rodadasGoleiro: item.datasGoleiro.size,
      partidasGoleiro: item.partidasGoleiro,
      golsSofridos: item.golsSofridos,
      mediaGolsSofridos,
    });
  }

  return resultado;
}

function extrairValorPrincipal(j: JogadorRankingAgregado, aba: AbaRanking): number {
  switch (aba) {
    case "gols":
      return j.gols;
    case "assistencias":
      return j.assistencias;
    case "participacoes":
      return j.participacoesGol;
    case "vitorias":
      return j.vitorias;
    case "aproveitamento":
      return j.aproveitamento;
    case "presenca":
      return j.rodadas;
    case "goleiros":
      return j.mediaGolsSofridos;
  }
}

function compararJogadoresAba(
  a: JogadorRankingAgregado,
  b: JogadorRankingAgregado,
  aba: AbaRanking,
): number {
  switch (aba) {
    case "gols":
      return (
        b.gols - a.gols ||
        b.participacoesGol - a.participacoesGol ||
        b.assistencias - a.assistencias ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "assistencias":
      return (
        b.assistencias - a.assistencias ||
        b.participacoesGol - a.participacoesGol ||
        b.gols - a.gols ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "participacoes":
      return (
        b.participacoesGol - a.participacoesGol ||
        b.gols - a.gols ||
        b.assistencias - a.assistencias ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "vitorias":
      return (
        b.vitorias - a.vitorias ||
        b.aproveitamento - a.aproveitamento ||
        b.gols - a.gols ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "aproveitamento":
      return (
        b.aproveitamento - a.aproveitamento ||
        b.vitorias - a.vitorias ||
        b.partidas - a.partidas ||
        b.rodadas - a.rodadas ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "presenca":
      return (
        b.rodadas - a.rodadas ||
        b.partidas - a.partidas ||
        b.gols - a.gols ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
    case "goleiros":
      return (
        a.mediaGolsSofridos - b.mediaGolsSofridos ||
        b.partidasGoleiro - a.partidasGoleiro ||
        a.golsSofridos - b.golsSofridos ||
        a.apelido.localeCompare(b.apelido, "pt-BR")
      );
  }
}

export function calcularRankingAba(params: {
  jogadores: JogadorRankingAgregado[];
  aba: AbaRanking;
  totalRodadasGrupo: number;
  percentualMinimoTaxa?: number;
  posicoesAnteriores?: Map<string, number>;
}): {
  minimoRodadas: number;
  elegiveis: ItemRankingOrdenado[];
  abaixoMinimo: ItemRankingOrdenado[];
} {
  const meta = ABAS_RANKING.find((a) => a.id === params.aba) ?? ABAS_RANKING[0];
  const minimoRodadas = calcularMinimoRodadasTaxa(
    params.totalRodadasGrupo,
    params.percentualMinimoTaxa ?? 0.3,
  );

  // Filtra participantes válidos para a aba (Presença aceita rodadas com partidas=0, como modo apenas_presenca)
  const candidatos =
    params.aba === "goleiros"
      ? params.jogadores.filter((j) => j.partidasGoleiro > 0)
      : params.aba === "presenca"
        ? params.jogadores.filter((j) => j.rodadas > 0)
        : params.jogadores.filter((j) => j.partidas > 0);

  const elegiveisRaw: JogadorRankingAgregado[] = [];
  const abaixoRaw: JogadorRankingAgregado[] = [];

  for (const j of candidatos) {
    if (meta.exigeMinimoTaxa) {
      const rodadasNaFuncao =
        params.aba === "goleiros" ? j.rodadasGoleiro : j.rodadas;
      if (rodadasNaFuncao < minimoRodadas) {
        abaixoRaw.push(j);
        continue;
      }
    }
    elegiveisRaw.push(j);
  }

  elegiveisRaw.sort((a, b) => compararJogadoresAba(a, b, params.aba));
  abaixoRaw.sort((a, b) => compararJogadoresAba(a, b, params.aba));

  // Empate real divide a posição (ex.: 1, 1, 3)
  let ultimaPosicao = 0;
  let ultimoValor: number | null = null;

  const elegiveis: ItemRankingOrdenado[] = elegiveisRaw.map((j, idx) => {
    const valorPrincipal = extrairValorPrincipal(j, params.aba);
    const posicaoRanking =
      ultimoValor !== null && valorPrincipal === ultimoValor
        ? ultimaPosicao
        : idx + 1;
    ultimaPosicao = posicaoRanking;
    ultimoValor = valorPrincipal;

    const posAnt = params.posicoesAnteriores?.get(j.membroId);
    const variacaoPosicao =
      posAnt !== undefined ? posAnt - posicaoRanking : null;

    return {
      ...j,
      posicaoRanking,
      valorPrincipal,
      variacaoPosicao,
    };
  });

  const abaixoMinimo: ItemRankingOrdenado[] = abaixoRaw.map((j) => ({
    ...j,
    posicaoRanking: 0,
    valorPrincipal: extrairValorPrincipal(j, params.aba),
    variacaoPosicao: null,
  }));

  return { minimoRodadas, elegiveis, abaixoMinimo };
}

export function gerarTextoRankingWhatsapp(params: {
  grupoNome: string;
  periodoLabel: string;
  aba: AbaRanking;
  itens: ItemRankingOrdenado[];
}): string {
  const meta = ABAS_RANKING.find((a) => a.id === params.aba) ?? ABAS_RANKING[0];
  const top5 = params.itens.slice(0, 5);
  const linhas = top5.map((item) => {
    const valorFormatado =
      params.aba === "goleiros"
        ? item.valorPrincipal.toFixed(2).replace(".", ",")
        : String(item.valorPrincipal);
    const unidade =
      params.aba === "aproveitamento"
        ? "%"
        : item.valorPrincipal === 1
          ? ` ${meta.unidadeSingular}`
          : ` ${meta.unidadePlural}`;
    return `${item.posicaoRanking}º *${item.apelido}* — ${valorFormatado}${unidade}`;
  });

  return [
    `*Ranking ${meta.label} — ${params.grupoNome} (${params.periodoLabel})*`,
    "",
    ...linhas,
    "",
    "Organizado no Peneira FC",
  ].join("\n");
}
