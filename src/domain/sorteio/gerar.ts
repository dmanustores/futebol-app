import { calcularPenalidades } from "./penalidades.ts";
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

const ORDEM_SNAKE: TimeLetra[] = [
  "A",
  "B",
  "C",
  "C",
  "B",
  "A",
  "A",
  "B",
  "C",
  "C",
  "B",
  "A",
];

/**
 * PRD 9.6 — Sorteio automático:
 * 1. Valida 15 titulares e exatamente 3 goleiros.
 * 2. 1 goleiro por time em ordem aleatória.
 * 3. 12 de linha ordenados por estrelas (empates aleatórios) em snake draft.
 * 4. Gera 500 variações trocando jogadores de linha, descarta violações de R1..R4.
 * 5. Calcula penalidade E1..E5 e escolhe aleatoriamente 1 entre as 10 melhores.
 */
export function gerarSorteioAutomatico(
  titulares: JogadorSorteio[],
  anterior: ParReferencia[] = [],
  config: ConfigSorteio = CONFIG_SORTEIO_PADRAO,
): ResultadoGeracaoAutomatica | ErroGeracaoAutomatica {
  if (titulares.length !== 15) {
    return {
      ok: false,
      codigo: "titulares_insuficientes",
      erro: `O sorteio automático exige exatamente 15 titulares ativos (atual: ${titulares.length}).`,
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
      erro: `Cadastre as estrelas de todos os jogadores de linha antes de sortear (faltam ${semEstrelas.length}).`,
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
  }));

  // 2. Base em snake draft (embaralha empates de estrelas)
  const linhaOrdenada = embaralhar(linha).sort(
    (a, b) => (b.estrelas ?? 0) - (a.estrelas ?? 0),
  );
  const baseLinha: AlocacaoSorteio[] = linhaOrdenada.map((j, idx) => ({
    inscricaoId: j.inscricaoId,
    membroId: j.membroId,
    time: ORDEM_SNAKE[idx],
    papel: "linha",
    estrelas: j.estrelas,
  }));

  const candidatos: Array<{
    alocacoes: AlocacaoSorteio[];
    penalidade: number;
    repeticao: number;
  }> = [];

  const avaliar = (linhaAloc: AlocacaoSorteio[]) => {
    const completa = [...alocacoesGoleiros, ...linhaAloc];
    const validacao = validarRegrasDuras(completa);
    if (!validacao.valido) return;
    const rep = calcularIndiceRepeticao(completa, anterior);
    const pen = calcularPenalidades(completa, rep.indicePercentual, config);
    candidatos.push({
      alocacoes: completa,
      penalidade: pen.total,
      repeticao: rep.indicePercentual,
    });
  };

  // Avalia a base inicial
  avaliar(baseLinha);

  // 3. Gera 500 variações trocando pares aleatórios de jogadores de linha entre times diferentes
  for (let v = 0; v < 500; v++) {
    const copia = baseLinha.map((a) => ({ ...a }));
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
    avaliar(copia);
  }

  if (candidatos.length === 0) {
    return {
      ok: false,
      codigo: "sem_combinacao_valida",
      erro: "Não foi possível gerar uma combinação válida com as regras atuais.",
    };
  }

  candidatos.sort((a, b) => a.penalidade - b.penalidade);
  const top = candidatos.slice(0, Math.min(10, candidatos.length));
  const escolhido = top[Math.floor(Math.random() * top.length)];

  return {
    ok: true,
    alocacoes: escolhido.alocacoes,
    penalidadeTotal: escolhido.penalidade,
    indiceRepeticao: escolhido.repeticao,
  };
}
