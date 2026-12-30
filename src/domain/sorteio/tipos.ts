export type TimeLetra = "A" | "B" | "C" | "D";
export type SlotAlocacaoTime = TimeLetra | "FIXO";
export type QuantidadeTimes = 2 | 3 | 4;
export type PapelAlocacao = "goleiro" | "linha";

export const TODOS_TIMES: readonly TimeLetra[] = ["A", "B", "C", "D"] as const;
export const TIMES: readonly TimeLetra[] = ["A", "B", "C"] as const;

export function ehTimeLetra(valor: string): valor is TimeLetra {
  return valor === "A" || valor === "B" || valor === "C" || valor === "D";
}

export function obterTimesAtivos(quantidadeTimes = 3): readonly TimeLetra[] {
  if (quantidadeTimes <= 2) return ["A", "B"] as const;
  if (quantidadeTimes >= 4) return ["A", "B", "C", "D"] as const;
  return ["A", "B", "C"] as const;
}

export interface JogadorSorteio {
  inscricaoId: string;
  membroId: string;
  apelido: string;
  posicao: PapelAlocacao;
  estrelas: number | null;
  ehConvidado?: boolean;
}

export interface AlocacaoSorteio {
  inscricaoId: string;
  membroId: string;
  time: SlotAlocacaoTime;
  papel: PapelAlocacao;
  posicao?: PapelAlocacao;
  estrelas: number | null;
  ehConvidado?: boolean;
}

export interface ConfigSorteio {
  quantidadeTimes: number; // 2, 3 (padrão) ou 4
  jogadoresLinhaPorTime: number; // padrão 4 (1 goleiro + 4 na linha = 5 por time -> 15 titulares)
  toleranciaEstrelas: number; // padrão 2
  limiteRepeticao: number; // padrão 60 (%)
  pesos: {
    e1: number; // 5★ + dois 4★
    e2: number; // dois 4★
    e3: number; // nível mal distribuído
    e4: number; // diferença soma > tolerância
    e5: number; // repetição >= limite
  };
}

export const CONFIG_SORTEIO_PADRAO: ConfigSorteio = {
  quantidadeTimes: 3,
  jogadoresLinhaPorTime: 4,
  toleranciaEstrelas: 2,
  limiteRepeticao: 60,
  pesos: {
    e1: 30,
    e2: 15,
    e3: 12,
    e4: 25,
    e5: 15,
  },
};

export function extrairConfigSorteio(raw: unknown): ConfigSorteio {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const quantidadeTimes =
    typeof obj.quantidade_times === "number" &&
    Number.isInteger(obj.quantidade_times) &&
    obj.quantidade_times >= 2 &&
    obj.quantidade_times <= 4
      ? obj.quantidade_times
      : CONFIG_SORTEIO_PADRAO.quantidadeTimes;

  const jogadoresLinhaPorTime =
    typeof obj.jogadores_linha_por_time === "number" &&
    Number.isInteger(obj.jogadores_linha_por_time) &&
    obj.jogadores_linha_por_time >= 3 &&
    obj.jogadores_linha_por_time <= 10
      ? obj.jogadores_linha_por_time
      : CONFIG_SORTEIO_PADRAO.jogadoresLinhaPorTime;

  const tolerancia =
    typeof obj.tolerancia_estrelas === "number" &&
    obj.tolerancia_estrelas >= 0 &&
    obj.tolerancia_estrelas <= 10
      ? obj.tolerancia_estrelas
      : CONFIG_SORTEIO_PADRAO.toleranciaEstrelas;

  const limiteRep =
    typeof obj.limite_repeticao === "number" &&
    obj.limite_repeticao >= 10 &&
    obj.limite_repeticao <= 100
      ? obj.limite_repeticao
      : CONFIG_SORTEIO_PADRAO.limiteRepeticao;

  return {
    quantidadeTimes,
    jogadoresLinhaPorTime,
    toleranciaEstrelas: tolerancia,
    limiteRepeticao: limiteRep,
    pesos: { ...CONFIG_SORTEIO_PADRAO.pesos },
  };
}

export const LIMITE_SORTEIOS_AUTO_PADRAO = 2;
export const LIMITE_SORTEIOS_AUTO_MAXIMO = 4;

export interface EstadoCotaSorteiosAuto {
  qtdAutomaticos: number;
  extrasLiberados: boolean;
  limiteAtual: number;
  restantes: number;
  atingiuLimiteInicial: boolean;
  atingiuLimiteMaximo: boolean;
  podeSortearAutomatico: boolean;
}

export function calcularCotaSorteiosAutomaticos(
  qtdAutomaticos: number,
  extrasLiberados: boolean,
): EstadoCotaSorteiosAuto {
  const qtd = Math.max(0, Math.floor(qtdAutomaticos));
  const limiteAtual = extrasLiberados
    ? LIMITE_SORTEIOS_AUTO_MAXIMO
    : LIMITE_SORTEIOS_AUTO_PADRAO;
  const restantes = Math.max(0, limiteAtual - qtd);
  const atingiuLimiteInicial =
    qtd >= LIMITE_SORTEIOS_AUTO_PADRAO && !extrasLiberados;
  const atingiuLimiteMaximo = qtd >= LIMITE_SORTEIOS_AUTO_MAXIMO;

  return {
    qtdAutomaticos: qtd,
    extrasLiberados,
    limiteAtual,
    restantes,
    atingiuLimiteInicial,
    atingiuLimiteMaximo,
    podeSortearAutomatico: qtd < limiteAtual,
  };
}

/**
 * Remove estrelas individuais e métricas de distribuição de força quando o perfil
 * atual não tem permissão para visualizar estrelas (`sort.ver_estrelas`).
 */
export function sanitizarAvaliacaoPorPermissao<
  TAloc extends { estrelas: number | null },
  TTitular extends { estrelas: number | null },
  TSorteio extends { penalidade_total?: number | null } | null | undefined,
  T extends {
    sorteio?: TSorteio;
    alocacoes: TAloc[];
    titulares?: TTitular[];
    penalidades: unknown;
  },
>(avaliacao: T, podeVerEstrelas: boolean): T {
  if (podeVerEstrelas) return avaliacao;
  return {
    ...avaliacao,
    ...(avaliacao.sorteio
      ? { sorteio: { ...avaliacao.sorteio, penalidade_total: 0 } }
      : {}),
    alocacoes: avaliacao.alocacoes.map((a) => ({ ...a, estrelas: null })),
    ...(Array.isArray(avaliacao.titulares)
      ? { titulares: avaliacao.titulares.map((t) => ({ ...t, estrelas: null })) }
      : {}),
    penalidades: null,
  };
}
