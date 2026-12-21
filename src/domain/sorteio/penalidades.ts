import {
  CONFIG_SORTEIO_PADRAO,
  ehTimeLetra,
  obterTimesAtivos,
  type AlocacaoSorteio,
  type ConfigSorteio,
  type TimeLetra,
} from "./tipos.ts";

export interface DetalhePenalidade {
  codigo: "E1" | "E2" | "E3" | "E4" | "E5";
  descricao: string;
  pontos: number;
}

export interface ResultadoPenalidades {
  total: number;
  detalhes: DetalhePenalidade[];
  somaPorTime: Record<TimeLetra, number>;
  niveisPorTime: Record<TimeLetra, number[]>;
  diferencaSoma: number;
}

/**
 * PRD 9.4 — Regras de equilíbrio (penalizam, mas não bloqueiam):
 * A soma de estrelas considera apenas quem está alocado na linha (goleiro não entra).
 */
export function calcularPenalidades(
  alocacoes: AlocacaoSorteio[],
  indiceRepeticaoAnterior = 0,
  config: ConfigSorteio = CONFIG_SORTEIO_PADRAO,
): ResultadoPenalidades {
  const timesAtivos = obterTimesAtivos(config.quantidadeTimes);
  const detalhes: DetalhePenalidade[] = [];
  const somaPorTime: Record<TimeLetra, number> = { A: 0, B: 0, C: 0, D: 0 };
  const niveisPorTime: Record<TimeLetra, number[]> = { A: [], B: [], C: [], D: [] };

  const contagemNivelPorTime: Record<TimeLetra, Record<number, number>> = {
    A: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    B: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    C: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    D: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };

  for (const a of alocacoes) {
    if (a.papel !== "linha" || a.estrelas === null || !ehTimeLetra(a.time)) continue;
    somaPorTime[a.time] += a.estrelas;
    niveisPorTime[a.time].push(a.estrelas);
    if (a.estrelas >= 1 && a.estrelas <= 5) {
      contagemNivelPorTime[a.time][a.estrelas] += 1;
    }
  }

  for (const t of timesAtivos) {
    niveisPorTime[t].sort((x, y) => y - x);
    const qtd5 = contagemNivelPorTime[t][5];
    const qtd4 = contagemNivelPorTime[t][4];

    // E1: Time com um jogador de 5 estrelas e dois (ou mais) de 4 estrelas
    if (qtd5 >= 1 && qtd4 >= 2) {
      detalhes.push({
        codigo: "E1",
        descricao: `Time ${t} tem jogador(es) 5★ junto com ${qtd4} jogadores de 4★.`,
        pontos: config.pesos.e1,
      });
    } else if (qtd4 >= 2) {
      // E2: Time com dois (ou mais) jogadores de 4 estrelas
      detalhes.push({
        codigo: "E2",
        descricao: `Time ${t} tem ${qtd4} jogadores de 4★.`,
        pontos: config.pesos.e2,
      });
    }
  }

  // E3: Nível de estrelas mal distribuído (um time com >= 2 de um nível enquanto outro tem 0)
  for (let nivel = 1; nivel <= 5; nivel++) {
    const counts = timesAtivos.map((t) => contagemNivelPorTime[t][nivel]);
    const temDoisOuMais = counts.some((c) => c >= 2);
    const temZero = counts.some((c) => c === 0);
    if (temDoisOuMais && temZero) {
      detalhes.push({
        codigo: "E3",
        descricao: `Nível ${nivel}★ concentrado em um time enquanto outro não tem nenhum.`,
        pontos: config.pesos.e3,
      });
    }
  }

  // E4: Diferença entre a soma de estrelas do time mais forte e do mais fraco acima da tolerância
  const somas = timesAtivos.map((t) => somaPorTime[t]);
  const diferenca = Math.max(...somas) - Math.min(...somas);
  if (diferenca > config.toleranciaEstrelas) {
    const excesso = diferenca - config.toleranciaEstrelas;
    detalhes.push({
      codigo: "E4",
      descricao: `Diferença de soma de estrelas entre times é ${diferenca} (tolerância: ${config.toleranciaEstrelas}).`,
      pontos: config.pesos.e4 * excesso,
    });
  }

  // E5: Índice de repetição acima do limite
  if (indiceRepeticaoAnterior >= config.limiteRepeticao) {
    detalhes.push({
      codigo: "E5",
      descricao: `Repetição de ${indiceRepeticaoAnterior}% em relação à semana passada (limite: ${config.limiteRepeticao}%).`,
      pontos: config.pesos.e5,
    });
  }

  const total = detalhes.reduce((s, d) => s + d.pontos, 0);
  return { total, detalhes, somaPorTime, niveisPorTime, diferencaSoma: diferenca };
}

/**
 * Pontuação fina de equilíbrio usada para desempatar e guiar o sorteio automático:
 * 1. Minimiza a diferença exata de soma de estrelas entre os times (0 < 1 < 2...).
 * 2. Evita concentrar 5★ + 4★ no mesmo time quando podem ser separados.
 * 3. Quando um time reúne 5★ + 4★, compensa pareando com jogadores 1★/2★ em vez de montar 5,4,3,2.
 * 4. Reduz a variância entre as somas dos times.
 */
export function calcularScoreEquilibrioFino(
  alocacoes: AlocacaoSorteio[],
  quantidadeTimes = 3,
): number {
  const timesAtivos = obterTimesAtivos(quantidadeTimes);
  const somaPorTime: Record<TimeLetra, number> = { A: 0, B: 0, C: 0, D: 0 };
  const contagem: Record<TimeLetra, Record<number, number>> = {
    A: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    B: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    C: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    D: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  let totalEstrelasLinha = 0;
  let totalUmEstrelaNoJogo = 0;

  for (const a of alocacoes) {
    if (a.papel !== "linha" || a.estrelas === null || !ehTimeLetra(a.time)) continue;
    somaPorTime[a.time] += a.estrelas;
    totalEstrelasLinha += a.estrelas;
    if (a.estrelas >= 1 && a.estrelas <= 5) {
      contagem[a.time][a.estrelas] += 1;
      if (a.estrelas === 1) totalUmEstrelaNoJogo += 1;
    }
  }

  const somas = timesAtivos.map((t) => somaPorTime[t]);
  const diferenca = Math.max(...somas) - Math.min(...somas);
  const media = totalEstrelasLinha / timesAtivos.length;
  const variancia = somas.reduce((acc, s) => acc + (s - media) ** 2, 0);

  let penalidadeTopo = 0;
  for (const t of timesAtivos) {
    const c = contagem[t];
    if (c[5] >= 1 && c[4] >= 1) {
      // Prefere separar 5★ e 4★ em times distintos quando possível
      penalidadeTopo += 15;
      // Se reuniu 5★ + 4★ sem compensar com 1★ (quando há 1★ no jogo) ou montou 5,4,3,2, penaliza forte
      if (totalUmEstrelaNoJogo > 0 && c[1] === 0) {
        penalidadeTopo += 35;
      }
      if (c[3] >= 1 && c[2] >= 1 && (totalUmEstrelaNoJogo > 0 || c[1] === 0)) {
        penalidadeTopo += 20;
      }
    }
  }

  return diferenca * 100 + Math.round(variancia * 10) + penalidadeTopo;
}
