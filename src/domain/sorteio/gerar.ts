import {
  calcularPenalidades,
  calcularScoreEquilibrioFino,
} from "./penalidades.ts";
import { calcularIndiceRepeticao, type ParReferencia } from "./repeticao.ts";
import {
  CONFIG_SORTEIO_PADRAO,
  ehTimeLetra,
  obterTimesAtivos,
  type AlocacaoSorteio,
  type ConfigSorteio,
  type JogadorSorteio,
  type TimeLetra,
} from "./tipos.ts";
import { validarRegrasDuras } from "./validar.ts";

export interface ResultadoGeracaoAutomatica {
  ok: true;
  alocacoes: AlocacaoSorteio[];
  penalidadeTotal: number;
  indiceRepeticao: number;
}

export interface ErroGeracaoAutomatica {
  ok: false;
  codigo:
    | "titulares_insuficientes"
    | "estrelas_ausentes"
    | "sem_combinacao_valida";
  erro: string;
}

export interface SugestaoGoleirosFixos {
  elegivel: boolean;
  listaCompletaParaFixos: boolean;
  totalGoleiros: number;
  totalLinha: number;
  totalTitularesNecessario: number;
  quantidadeTimes: number;
  jogadoresLinhaPorTime: number;
  motivo?: string;
}

/**
 * Avalia se a lista ativa é elegível para o modo de 2 goleiros fixos
 * (2 goleiros fixos nos gols + times de linha se revezando em 3+ times).
 */
export function avaliarSugestaoGoleirosFixos(
  titulares: JogadorSorteio[],
  config: ConfigSorteio = CONFIG_SORTEIO_PADRAO,
): SugestaoGoleirosFixos {
  const timesAtivos = obterTimesAtivos(config.quantidadeTimes);
  const goleiros = titulares.filter((j) => j.posicao === "goleiro");
  const linha = titulares.filter((j) => j.posicao === "linha");
  const linhaNecessariaCompleta =
    timesAtivos.length * config.jogadoresLinhaPorTime;
  const totalTitularesNecessario = 2 + linhaNecessariaCompleta;

  if (timesAtivos.length < 3) {
    return {
      elegivel: false,
      listaCompletaParaFixos: false,
      totalGoleiros: goleiros.length,
      totalLinha: linha.length,
      totalTitularesNecessario,
      quantidadeTimes: timesAtivos.length,
      jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
      motivo: "Modo 2 goleiros fixos requer 3 ou mais times configurados.",
    };
  }

  if (goleiros.length !== 2) {
    return {
      elegivel: false,
      listaCompletaParaFixos: false,
      totalGoleiros: goleiros.length,
      totalLinha: linha.length,
      totalTitularesNecessario,
      quantidadeTimes: timesAtivos.length,
      jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
      motivo: "São necessários exatamente 2 goleiros para ficarem fixos.",
    };
  }

  const minimoLinha = timesAtivos.length * 2;
  if (linha.length < minimoLinha) {
    return {
      elegivel: false,
      listaCompletaParaFixos: false,
      totalGoleiros: goleiros.length,
      totalLinha: linha.length,
      totalTitularesNecessario,
      quantidadeTimes: timesAtivos.length,
      jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
      motivo: `São necessários pelo menos ${minimoLinha} jogadores de linha para ${timesAtivos.length} times.`,
    };
  }

  if (linha.length > linhaNecessariaCompleta) {
    return {
      elegivel: false,
      listaCompletaParaFixos: false,
      totalGoleiros: goleiros.length,
      totalLinha: linha.length,
      totalTitularesNecessario,
      quantidadeTimes: timesAtivos.length,
      jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
      motivo: `Há mais jogadores de linha (${linha.length}) do que ${linhaNecessariaCompleta} vagas de linha.`,
    };
  }

  const listaCompletaParaFixos = linha.length === linhaNecessariaCompleta;
  return {
    elegivel: true,
    listaCompletaParaFixos,
    totalGoleiros: goleiros.length,
    totalLinha: linha.length,
    totalTitularesNecessario,
    quantidadeTimes: timesAtivos.length,
    jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
  };
}

function embaralhar<T>(lista: T[]): T[] {
  const arr = [...lista];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function gerarOrdemSnakePorCapacidade(
  totalLinha: number,
  slotsLinhaPorTime: Record<TimeLetra, number>,
  timesAtivos: readonly TimeLetra[],
): TimeLetra[] {
  const restante: Record<TimeLetra, number> = { ...slotsLinhaPorTime };
  const ordem: TimeLetra[] = [];
  let rodada = 0;
  while (ordem.length < totalLinha) {
    const seq: readonly TimeLetra[] =
      rodada % 2 === 0 ? timesAtivos : [...timesAtivos].reverse();
    let adicionou = false;
    for (const t of seq) {
      if (ordem.length >= totalLinha) break;
      if (restante[t] > 0) {
        ordem.push(t);
        restante[t] -= 1;
        adicionou = true;
      }
    }
    if (!adicionou) break;
    rodada += 1;
  }
  return ordem;
}

/**
 * Gera distribuição compensada pareando os extremos (mais forte + mais fraco),
 * de modo que times com 5★/4★ recebam naturalmente 1★/2★ em vez de empilhar 5, 4, 3, 2.
 */
function gerarBaseCompensada(
  linhaOrdenadaDesc: JogadorSorteio[],
  slotsLinhaPorTime: Record<TimeLetra, number>,
  timesAtivos: readonly TimeLetra[],
): AlocacaoSorteio[] {
  const n = linhaOrdenadaDesc.length;
  const duplas: Array<[JogadorSorteio, JogadorSorteio | null]> = [];
  let esq = 0;
  let dir = n - 1;
  while (esq <= dir) {
    if (esq === dir) {
      duplas.push([linhaOrdenadaDesc[esq], null]);
    } else {
      duplas.push([linhaOrdenadaDesc[esq], linhaOrdenadaDesc[dir]]);
    }
    esq += 1;
    dir -= 1;
  }

  const restante: Record<TimeLetra, number> = { ...slotsLinhaPorTime };
  const alocacoes: AlocacaoSorteio[] = [];
  const sobras: JogadorSorteio[] = [];

  const adicionar = (j: JogadorSorteio, time: TimeLetra) => {
    alocacoes.push({
      inscricaoId: j.inscricaoId,
      membroId: j.membroId,
      time,
      papel: "linha",
      posicao: j.posicao,
      estrelas: j.estrelas,
      ehConvidado: j.ehConvidado,
    });
    restante[time] -= 1;
  };

  let rodada = 0;
  let idx = 0;
  while (idx < duplas.length) {
    const seq: readonly TimeLetra[] =
      rodada % 2 === 0 ? timesAtivos : [...timesAtivos].reverse();
    let alocouNaRodada = false;
    for (const time of seq) {
      if (idx >= duplas.length) break;
      const [a, b] = duplas[idx];
      if (b && restante[time] >= 2) {
        adicionar(a, time);
        adicionar(b, time);
        idx += 1;
        alocouNaRodada = true;
      } else if (!b && restante[time] >= 1) {
        adicionar(a, time);
        idx += 1;
        alocouNaRodada = true;
      }
    }
    if (!alocouNaRodada) {
      // Sobra para distribuir individualmente quando algum time tem capacidade ímpar
      const [a, b] = duplas[idx];
      sobras.push(a);
      if (b) sobras.push(b);
      idx += 1;
    }
    rodada += 1;
  }

  for (const jogador of sobras) {
    const destino = timesAtivos.find((t) => restante[t] > 0);
    if (destino) {
      adicionar(jogador, destino);
    }
  }

  return alocacoes;
}

/**
 * PRD 9.6 — Sorteio automático:
 * 1. Valida titulares (3 * (1 goleiro + jogadoresLinhaPorTime)). Funciona com 0, 1, 2, 3 ou mais goleiros.
 * 2. Aloca até 1 goleiro por time em ordem aleatória (excedentes vão para a linha).
 * 3. Gera sementes (Snake Draft + Draft Compensado 5,4 com 1,2).
 * 4. Gera variações e aplica busca local (trocas entre times) descartando violações de R1..R4.
 * 5. Calcula penalidades E1..E5 + equilíbrio fino e escolhe aleatoriamente entre as melhores empatadas no ótimo.
 */
export function gerarSorteioAutomatico(
  titulares: JogadorSorteio[],
  anterior: ParReferencia[] = [],
  config: ConfigSorteio = CONFIG_SORTEIO_PADRAO,
  opcoes?: { permitirIncompleto?: boolean; goleirosFixos?: boolean },
): ResultadoGeracaoAutomatica | ErroGeracaoAutomatica {
  const timesAtivos = obterTimesAtivos(config.quantidadeTimes);
  const goleirosFixos = Boolean(opcoes?.goleirosFixos);
  const jogadoresPorTime = config.jogadoresLinhaPorTime + 1;
  const totalTitularesEsperado = goleirosFixos
    ? 2 + timesAtivos.length * config.jogadoresLinhaPorTime
    : timesAtivos.length * jogadoresPorTime;
  const permitirIncompleto = Boolean(opcoes?.permitirIncompleto);

  const goleirosTitulares = titulares.filter((j) => j.posicao === "goleiro");
  const linhaTitulares = titulares.filter((j) => j.posicao === "linha");

  if (goleirosFixos) {
    if (timesAtivos.length < 3) {
      return {
        ok: false,
        codigo: "titulares_insuficientes",
        erro: "O modo de 2 goleiros fixos exige 3 ou mais times configurados.",
      };
    }
    if (goleirosTitulares.length !== 2) {
      return {
        ok: false,
        codigo: "titulares_insuficientes",
        erro: `O modo de 2 goleiros fixos exige exatamente 2 goleiros na lista (atual: ${goleirosTitulares.length}).`,
      };
    }
  }

  if (!permitirIncompleto && titulares.length !== totalTitularesEsperado) {
    return {
      ok: false,
      codigo: "titulares_insuficientes",
      erro: goleirosFixos
        ? `O sorteio com 2 goleiros fixos exige exatamente ${totalTitularesEsperado} titulares ativos (2 goleiros fixos + ${timesAtivos.length} times de ${config.jogadoresLinhaPorTime} jogadores de linha; atual: ${titulares.length}).`
        : `O sorteio automático exige exatamente ${totalTitularesEsperado} titulares ativos (${timesAtivos.length} times de ${jogadoresPorTime} jogadores; atual: ${titulares.length}).`,
    };
  }

  if (permitirIncompleto) {
    const minimoIncompleto = goleirosFixos
      ? 2 + timesAtivos.length * 2
      : timesAtivos.length * 2;
    if (titulares.length < minimoIncompleto) {
      return {
        ok: false,
        codigo: "titulares_insuficientes",
        erro: `São necessários pelo menos ${minimoIncompleto} titulares (mínimo 2 por time) para sortear com lista incompleta (atual: ${titulares.length}).`,
      };
    }
    if (titulares.length > totalTitularesEsperado) {
      return {
        ok: false,
        codigo: "titulares_insuficientes",
        erro: `Há mais titulares (${titulares.length}) do que o limite configurado (${totalTitularesEsperado}).`,
      };
    }
  }

  const semEstrelas = linhaTitulares.filter(
    (j) => j.estrelas === null || j.estrelas < 1 || j.estrelas > 5,
  );
  if (semEstrelas.length > 0) {
    return {
      ok: false,
      codigo: "estrelas_ausentes",
      erro: `Defina as estrelas de todos os jogadores de linha antes de sortear (faltam ${semEstrelas.length}).`,
    };
  }

  const qtdJogadoresParaTimes = goleirosFixos
    ? linhaTitulares.length
    : titulares.length;
  const basePorTime = Math.floor(qtdJogadoresParaTimes / timesAtivos.length);
  const sobra = qtdJogadoresParaTimes % timesAtivos.length;
  const capacidadePorTime: Record<TimeLetra, number> = { A: 0, B: 0, C: 0, D: 0 };
  timesAtivos.forEach((t, idx) => {
    capacidadePorTime[t] = permitirIncompleto
      ? basePorTime + (idx < sobra ? 1 : 0)
      : goleirosFixos
        ? config.jogadoresLinhaPorTime
        : jogadoresPorTime;
  });

  // 1. Goleiros (fixos nos 2 gols ou alocados em ordem aleatória nos times)
  let alocacoesGoleiros: AlocacaoSorteio[] = [];
  let linhaCompleta: JogadorSorteio[] = [];
  const slotsLinhaPorTime: Record<TimeLetra, number> = { ...capacidadePorTime };

  if (goleirosFixos) {
    alocacoesGoleiros = embaralhar(goleirosTitulares).map((g) => ({
      inscricaoId: g.inscricaoId,
      membroId: g.membroId,
      time: "FIXO",
      papel: "goleiro",
      posicao: g.posicao,
      estrelas: g.estrelas,
      ehConvidado: g.ehConvidado,
    }));
    linhaCompleta = [...linhaTitulares];
  } else {
    const goleirosEmbaralhados = embaralhar(goleirosTitulares);
    const timesEmbaralhados = embaralhar([...timesAtivos]);
    const goleirosAlocados = goleirosEmbaralhados.slice(0, timesAtivos.length);
    const goleirosExcedentes = goleirosEmbaralhados.slice(timesAtivos.length);

    alocacoesGoleiros = goleirosAlocados.map((g, idx) => ({
      inscricaoId: g.inscricaoId,
      membroId: g.membroId,
      time: timesEmbaralhados[idx],
      papel: "goleiro",
      posicao: g.posicao,
      estrelas: g.estrelas,
      ehConvidado: g.ehConvidado,
    }));

    for (const g of alocacoesGoleiros) {
      if (ehTimeLetra(g.time)) {
        slotsLinhaPorTime[g.time] -= 1;
      }
    }

    linhaCompleta = [...linhaTitulares, ...goleirosExcedentes];
  }

  // 2. Sementes iniciais (Snake Draft + Compensação Alto-Baixo)
  const ordemSnake = gerarOrdemSnakePorCapacidade(
    linhaCompleta.length,
    slotsLinhaPorTime,
    timesAtivos,
  );
  const linhaOrdenada = embaralhar(linhaCompleta).sort(
    (a, b) => (b.estrelas ?? 3) - (a.estrelas ?? 3),
  );
  const baseSnake: AlocacaoSorteio[] = linhaOrdenada.map((j, idx) => ({
    inscricaoId: j.inscricaoId,
    membroId: j.membroId,
    time: ordemSnake[idx],
    papel: "linha",
    posicao: j.posicao,
    estrelas: j.estrelas,
    ehConvidado: j.ehConvidado,
  }));
  const baseCompensada = gerarBaseCompensada(
    linhaOrdenada,
    slotsLinhaPorTime,
    timesAtivos,
  );

  interface CandidatoAvaliado {
    alocacoes: AlocacaoSorteio[];
    penalidade: number;
    scoreFino: number;
    diferencaSoma: number;
    repeticao: number;
  }

  const candidatos: CandidatoAvaliado[] = [];
  const assinaturasVistas = new Set<string>();

  const avaliar = (linhaAloc: AlocacaoSorteio[]): CandidatoAvaliado | null => {
    const completa = [...alocacoesGoleiros, ...linhaAloc];
    const validacao = validarRegrasDuras(completa, {
      jogadoresPorTime,
      jogadoresLinhaPorTime: config.jogadoresLinhaPorTime,
      quantidadeTimes: timesAtivos.length,
      permitirIncompleto,
      goleirosFixos,
    });
    if (!validacao.valido) return null;

    const assinatura = timesAtivos.map((t) =>
      linhaAloc
        .filter((a) => a.time === t)
        .map((a) => a.inscricaoId)
        .sort()
        .join(","),
    ).join("|");
    if (assinaturasVistas.has(assinatura)) return null;
    assinaturasVistas.add(assinatura);

    const rep = calcularIndiceRepeticao(completa, anterior);
    const pen = calcularPenalidades(completa, rep.indicePercentual, config);
    const scoreFino = calcularScoreEquilibrioFino(completa, timesAtivos.length);
    const cand: CandidatoAvaliado = {
      alocacoes: completa,
      penalidade: pen.total,
      scoreFino,
      diferencaSoma: pen.diferencaSoma,
      repeticao: rep.indicePercentual,
    };
    candidatos.push(cand);
    return cand;
  };

  // Refinamento local por troca entre times (hill-climbing focado e rápido)
  const refinarLocalmente = (inicial: AlocacaoSorteio[]) => {
    let atualLinha = inicial.map((a) => ({ ...a }));
    let melhorRes = avaliar(atualLinha);
    const custoTotal = (c: CandidatoAvaliado | null) =>
      c ? c.penalidade * 1000 + c.scoreFino * 10 + c.repeticao : Infinity;

    for (let passo = 0; passo < 10; passo++) {
      let melhorou = false;
      for (let i = 0; i < atualLinha.length; i++) {
        for (let j = i + 1; j < atualLinha.length; j++) {
          if (atualLinha[i].time === atualLinha[j].time) continue;
          if (atualLinha[i].estrelas === atualLinha[j].estrelas) continue;

          const tentativa = atualLinha.map((a) => ({ ...a }));
          const tmp = tentativa[i].time;
          tentativa[i].time = tentativa[j].time;
          tentativa[j].time = tmp;

          const resTentativa = avaliar(tentativa);
          if (custoTotal(resTentativa) < custoTotal(melhorRes)) {
            atualLinha = tentativa;
            melhorRes = resTentativa;
            melhorou = true;
            break;
          }
        }
        if (melhorou) break;
      }
      if (!melhorou) break;
    }
  };

  refinarLocalmente(baseCompensada);
  refinarLocalmente(baseSnake);

  // 3. Gera variações a partir das sementes e refina as primeiras
  const sementes = [baseCompensada, baseSnake];
  for (let v = 0; v < 400; v++) {
    const base = sementes[v % sementes.length];
    const copia = base.map((a) => ({ ...a }));
    const trocas = 1 + (v % 4);
    for (let s = 0; s < trocas; s++) {
      const i = Math.floor(Math.random() * copia.length);
      const j = Math.floor(Math.random() * copia.length);
      if (i !== j && copia[i].time !== copia[j].time) {
        const tmp = copia[i].time;
        copia[i].time = copia[j].time;
        copia[j].time = tmp;
      }
    }
    const cand = avaliar(copia);
    if (cand && v < 6) {
      refinarLocalmente(copia);
    }
  }

  if (candidatos.length === 0) {
    return {
      ok: false,
      codigo: "sem_combinacao_valida",
      erro: "Não foi possível gerar uma combinação válida com as regras atuais.",
    };
  }

  candidatos.sort((a, b) => {
    if (a.penalidade !== b.penalidade) return a.penalidade - b.penalidade;
    if (a.diferencaSoma !== b.diferencaSoma) return a.diferencaSoma - b.diferencaSoma;
    if (a.scoreFino !== b.scoreFino) return a.scoreFino - b.scoreFino;
    return a.repeticao - b.repeticao;
  });

  const melhor = candidatos[0];
  const empatadosNoOtimo = candidatos.filter(
    (c) =>
      c.penalidade === melhor.penalidade &&
      c.diferencaSoma === melhor.diferencaSoma &&
      c.scoreFino <= melhor.scoreFino + 15,
  );
  const poolEscolha = empatadosNoOtimo.slice(0, Math.min(10, empatadosNoOtimo.length));
  const escolhido = poolEscolha[Math.floor(Math.random() * poolEscolha.length)];

  return {
    ok: true,
    alocacoes: escolhido.alocacoes,
    penalidadeTotal: escolhido.penalidade,
    indiceRepeticao: escolhido.repeticao,
  };
}
