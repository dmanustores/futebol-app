import {
  calcularPenalidades,
  calcularScoreEquilibrioFino,
} from "./penalidades.ts";
import { calcularIndiceRepeticao, type ParReferencia } from "./repeticao.ts";
import {
  CONFIG_SORTEIO_PADRAO,
  TIMES,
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
    | "goleiros_incompativeis"
    | "estrelas_ausentes"
    | "sem_combinacao_valida";
  erro: string;
  goleirosEncontrados?: number;
}

function embaralhar<T>(lista: T[]): T[] {
  const arr = [...lista];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function gerarOrdemSnake(totalLinha: number): TimeLetra[] {
  const ordem: TimeLetra[] = [];
  let rodada = 0;
  while (ordem.length < totalLinha) {
    const seq: readonly TimeLetra[] =
      rodada % 2 === 0 ? TIMES : [...TIMES].reverse();
    for (const t of seq) {
      if (ordem.length >= totalLinha) break;
      ordem.push(t);
    }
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

  const alocacoes: AlocacaoSorteio[] = [];
  let rodada = 0;
  let idx = 0;
  while (idx < duplas.length) {
    const seq: readonly TimeLetra[] =
      rodada % 2 === 0 ? TIMES : [...TIMES].reverse();
    for (const time of seq) {
      if (idx >= duplas.length) break;
      const [a, b] = duplas[idx];
      alocacoes.push({
        inscricaoId: a.inscricaoId,
        membroId: a.membroId,
        time,
        papel: "linha",
        estrelas: a.estrelas,
        ehConvidado: a.ehConvidado,
      });
      if (b) {
        alocacoes.push({
          inscricaoId: b.inscricaoId,
          membroId: b.membroId,
          time,
          papel: "linha",
          estrelas: b.estrelas,
          ehConvidado: b.ehConvidado,
        });
      }
      idx += 1;
    }
    rodada += 1;
  }

  return alocacoes;
}

/**
 * PRD 9.6 — Sorteio automático:
 * 1. Valida titulares (3 * (1 goleiro + jogadoresLinhaPorTime)) e exatamente 3 goleiros.
 * 2. 1 goleiro por time em ordem aleatória.
 * 3. Gera sementes (Snake Draft + Draft Compensado 5,4 com 1,2).
 * 4. Gera variações e aplica busca local (trocas entre times) descartando violações de R1..R4.
 * 5. Calcula penalidades E1..E5 + equilíbrio fino e escolhe aleatoriamente entre as melhores empatadas no ótimo.
 */
export function gerarSorteioAutomatico(
  titulares: JogadorSorteio[],
  anterior: ParReferencia[] = [],
  config: ConfigSorteio = CONFIG_SORTEIO_PADRAO,
): ResultadoGeracaoAutomatica | ErroGeracaoAutomatica {
  const jogadoresPorTime = config.jogadoresLinhaPorTime + 1;
  const totalTitularesEsperado = TIMES.length * jogadoresPorTime;

  if (titulares.length !== totalTitularesEsperado) {
    return {
      ok: false,
      codigo: "titulares_insuficientes",
      erro: `O sorteio automático exige exatamente ${totalTitularesEsperado} titulares ativos (${TIMES.length} times de 1 goleiro + ${config.jogadoresLinhaPorTime} na linha; atual: ${titulares.length}).`,
    };
  }

  const goleiros = titulares.filter((j) => j.posicao === "goleiro");
  if (goleiros.length !== 3) {
    return {
      ok: false,
      codigo: "goleiros_incompativeis",
      erro: `Sorteio automático bloqueado: há ${goleiros.length} goleiro(s) titular(es). O automático exige exatamente 3 goleiros. Use a montagem manual.`,
      goleirosEncontrados: goleiros.length,
    };
  }

  const linha = titulares.filter((j) => j.posicao === "linha");
  const semEstrelas = linha.filter(
    (j) => j.estrelas === null || j.estrelas < 1 || j.estrelas > 5,
  );
  if (semEstrelas.length > 0) {
    return {
      ok: false,
      codigo: "estrelas_ausentes",
      erro: `Defina as estrelas de todos os jogadores de linha antes de sortear (faltam ${semEstrelas.length}).`,
    };
  }

  // 1. Goleiros em ordem aleatória
  const goleirosEmbaralhados = embaralhar(goleiros);
  const alocacoesGoleiros: AlocacaoSorteio[] = TIMES.map((time, idx) => ({
    inscricaoId: goleirosEmbaralhados[idx].inscricaoId,
    membroId: goleirosEmbaralhados[idx].membroId,
    time,
    papel: "goleiro",
    estrelas: goleirosEmbaralhados[idx].estrelas,
    ehConvidado: goleirosEmbaralhados[idx].ehConvidado,
  }));

  // 2. Sementes iniciais (Snake Draft + Compensação Alto-Baixo)
  const ordemSnake = gerarOrdemSnake(linha.length);
  const linhaOrdenada = embaralhar(linha).sort(
    (a, b) => (b.estrelas ?? 0) - (a.estrelas ?? 0),
  );
  const baseSnake: AlocacaoSorteio[] = linhaOrdenada.map((j, idx) => ({
    inscricaoId: j.inscricaoId,
    membroId: j.membroId,
    time: ordemSnake[idx],
    papel: "linha",
    estrelas: j.estrelas,
    ehConvidado: j.ehConvidado,
  }));
  const baseCompensada = gerarBaseCompensada(linhaOrdenada);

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
    const validacao = validarRegrasDuras(completa, { jogadoresPorTime });
    if (!validacao.valido) return null;

    const assinatura = TIMES.map((t) =>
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
    const scoreFino = calcularScoreEquilibrioFino(completa);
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
