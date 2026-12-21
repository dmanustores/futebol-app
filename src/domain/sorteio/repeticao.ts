import { TODOS_TIMES, type AlocacaoSorteio, type SlotAlocacaoTime } from "./tipos.ts";

export interface ParReferencia {
  membroId: string;
  time: SlotAlocacaoTime;
}

export interface ResultadoRepeticao {
  indicePercentual: number;
  paresRepetidos: number;
  totalParesReferencia: number;
}

export type NivelAlertaRepeticao = "nenhum" | "amarelo" | "vermelho";

export interface AvaliacaoAlertaRepeticao {
  nivel: NivelAlertaRepeticao;
  mensagem: string | null;
  exigeJustificativa: boolean;
}

function chavePar(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function extrairParesPorTime(lista: ParReferencia[]): Set<string> {
  const pares = new Set<string>();
  for (const t of TODOS_TIMES) {
    const membros = lista.filter((x) => x.time === t).map((x) => x.membroId);
    for (let i = 0; i < membros.length; i++) {
      for (let j = i + 1; j < membros.length; j++) {
        pares.add(chavePar(membros[i], membros[j]));
      }
    }
  }
  return pares;
}

/**
 * PRD 10.1:
 * - Compara o sorteio atual com o sorteio confirmado anterior.
 * - Pares de referência: duplas que ficaram juntas no jogo anterior e estão ambas no sorteio atual.
 * - O nome do time (A, B ou C) não importa.
 * - Sem sorteio anterior ou sem pares de referência, retorna índice 0.
 */
export function calcularIndiceRepeticao(
  atuais: Pick<AlocacaoSorteio, "membroId" | "time">[],
  anteriores: ParReferencia[],
): ResultadoRepeticao {
  if (atuais.length === 0 || anteriores.length === 0) {
    return { indicePercentual: 0, paresRepetidos: 0, totalParesReferencia: 0 };
  }

  const presentesNoAtual = new Set(atuais.map((a) => a.membroId));
  const anterioresFiltrados = anteriores.filter((a) =>
    presentesNoAtual.has(a.membroId),
  );

  const paresReferencia = extrairParesPorTime(anterioresFiltrados);
  if (paresReferencia.size === 0) {
    return { indicePercentual: 0, paresRepetidos: 0, totalParesReferencia: 0 };
  }

  const paresAtuais = extrairParesPorTime(atuais);
  let repetidos = 0;
  for (const par of paresReferencia) {
    if (paresAtuais.has(par)) {
      repetidos += 1;
    }
  }

  const indicePercentual = Math.round((repetidos / paresReferencia.size) * 100);
  return {
    indicePercentual,
    paresRepetidos: repetidos,
    totalParesReferencia: paresReferencia.size,
  };
}

/**
 * PRD 10.2:
 * - >= limite em relação à semana anterior → Amarelo.
 * - >= limite em relação à semana anterior E também à retrasada → Vermelho (exige justificativa).
 */
export function avaliarAlertaRepeticao(
  indiceAnterior: number,
  indiceRetrasada: number,
  limite = 60,
): AvaliacaoAlertaRepeticao {
  if (indiceAnterior >= limite && indiceRetrasada >= limite) {
    return {
      nivel: "vermelho",
      mensagem: `Times repetidos em relação às duas últimas semanas (${indiceAnterior}% e ${indiceRetrasada}%). Justificativa obrigatória.`,
      exigeJustificativa: true,
    };
  }

  if (indiceAnterior >= limite) {
    return {
      nivel: "amarelo",
      mensagem: `Times ${indiceAnterior}% iguais aos da semana passada.`,
      exigeJustificativa: false,
    };
  }

  return {
    nivel: "nenhum",
    mensagem: null,
    exigeJustificativa: false,
  };
}
