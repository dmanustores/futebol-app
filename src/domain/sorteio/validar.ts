import { ehTimeLetra, obterTimesAtivos, type AlocacaoSorteio, type TimeLetra } from "./tipos.ts";

export interface ViolacaoRegraDura {
  codigo: "R1" | "R2" | "R3" | "R4" | "ESTRELAS";
  mensagem: string;
}

export interface ResultadoValidacaoDura {
  valido: boolean;
  violacoes: ViolacaoRegraDura[];
}

/**
 * PRD 9.3 — Regras duras (bloqueiam a confirmação):
 * - R1: Exatamente 1 goleiro por time.
 * - R2: Nenhum jogador em mais de um time.
 * - R3: Cada time com exatamente 5 jogadores (quando não é montagem incompleta liberada pelo ADM).
 * - R4: Nenhum time com 2 jogadores de linha de 5 estrelas.
 *       Se houver mais de 3 jogadores de linha de 5 estrelas, diferença máxima de 1 entre os times.
 */
export function validarRegrasDuras(
  alocacoes: AlocacaoSorteio[],
  opcoes?: {
    permitirIncompleto?: boolean;
    goleirosFixos?: boolean;
    jogadoresPorTime?: number;
    jogadoresLinhaPorTime?: number;
    quantidadeTimes?: number;
  },
): ResultadoValidacaoDura {
  const violacoes: ViolacaoRegraDura[] = [];
  const permitirIncompleto = Boolean(opcoes?.permitirIncompleto);
  const goleirosFixos = Boolean(opcoes?.goleirosFixos);
  const jogadoresPorTime = opcoes?.jogadoresPorTime ?? 5;
  const jogadoresLinhaPorTime =
    opcoes?.jogadoresLinhaPorTime ?? Math.max(1, jogadoresPorTime - 1);
  const timesAtivos = obterTimesAtivos(opcoes?.quantidadeTimes ?? 3);

  // R2: Nenhum jogador em mais de um time
  const vistos = new Set<string>();
  const duplicados = new Set<string>();
  for (const a of alocacoes) {
    if (vistos.has(a.inscricaoId)) {
      duplicados.add(a.inscricaoId);
    }
    vistos.add(a.inscricaoId);
  }
  if (duplicados.size > 0) {
    violacoes.push({
      codigo: "R2",
      mensagem: "Há jogador alocado em mais de um time.",
    });
  }

  const porTime: Record<TimeLetra, AlocacaoSorteio[]> = {
    A: [],
    B: [],
    C: [],
    D: [],
  };
  const fixos: AlocacaoSorteio[] = [];
  const setAtivos = new Set<TimeLetra>(timesAtivos);
  for (const a of alocacoes) {
    if (a.time === "FIXO") {
      fixos.push(a);
      if (!goleirosFixos) {
        violacoes.push({
          codigo: "R1",
          mensagem: "Este sorteio não está no modo Goleiros Fixos.",
        });
      }
      continue;
    }
    if (!ehTimeLetra(a.time)) {
      violacoes.push({
        codigo: "R3",
        mensagem: `Time inválido (${a.time}).`,
      });
      continue;
    }
    porTime[a.time].push(a);
    if (!setAtivos.has(a.time)) {
      violacoes.push({
        codigo: "R3",
        mensagem: `Time ${a.time} não está ativo nesta configuração (${timesAtivos.length} times).`,
      });
    }
  }

  if (goleirosFixos) {
    const fixosGoleiros = fixos.filter((a) => a.papel === "goleiro");
    if (fixosGoleiros.length !== 2 || fixos.length !== 2) {
      violacoes.push({
        codigo: "R1",
        mensagem: `O modo Goleiros Fixos exige exatamente 2 goleiros fixos (atual: ${fixosGoleiros.length}).`,
      });
    }
  }

  const totalGoleiros = alocacoes.filter((a) => a.papel === "goleiro").length;
  const capacidadeEsperada = goleirosFixos
    ? jogadoresLinhaPorTime
    : jogadoresPorTime;

  // R1 e R3 por time
  for (const t of timesAtivos) {
    const lista = porTime[t];
    const goleiros = lista.filter((a) => a.papel === "goleiro").length;

    if (goleirosFixos) {
      if (goleiros > 0) {
        violacoes.push({
          codigo: "R1",
          mensagem: `No modo Goleiros Fixos, o Time ${t} deve ter apenas jogadores de linha.`,
        });
      }
    } else if (goleiros > 1) {
      violacoes.push({
        codigo: "R1",
        mensagem: `Time ${t} tem ${goleiros} goleiros (máximo 1 por time).`,
      });
    } else if (!permitirIncompleto && totalGoleiros >= timesAtivos.length && goleiros === 0) {
      violacoes.push({
        codigo: "R1",
        mensagem: `Time ${t} precisa de 1 goleiro (atual: 0).`,
      });
    }

    if (permitirIncompleto) {
      if (lista.length > capacidadeEsperada) {
        violacoes.push({
          codigo: "R3",
          mensagem: `Time ${t} tem ${lista.length} jogadores (máximo ${capacidadeEsperada} por time).`,
        });
      }
    } else if (lista.length !== capacidadeEsperada) {
      violacoes.push({
        codigo: "R3",
        mensagem: goleirosFixos
          ? `Time ${t} precisa de exatamente ${capacidadeEsperada} jogadores de linha (atual: ${lista.length}).`
          : `Time ${t} precisa de exatamente ${capacidadeEsperada} jogadores (atual: ${lista.length}).`,
      });
    }
  }

  // R4: Distribuição de jogadores de linha com 5 estrelas
  const cincoEstrelasPorTime = timesAtivos.map(
    (t) =>
      porTime[t].filter((a) => a.papel === "linha" && a.estrelas === 5).length,
  );
  const totalCincoEstrelas = cincoEstrelasPorTime.reduce((s, n) => s + n, 0);

  if (totalCincoEstrelas <= timesAtivos.length) {
    const algumComMaisDeUm = cincoEstrelasPorTime.some((n) => n > 1);
    if (algumComMaisDeUm) {
      violacoes.push({
        codigo: "R4",
        mensagem:
          "Nenhum time pode ter 2 ou mais jogadores de linha com 5 estrelas.",
      });
    }
  } else {
    const max = Math.max(...cincoEstrelasPorTime);
    const min = Math.min(...cincoEstrelasPorTime);
    if (max - min > 1) {
      violacoes.push({
        codigo: "R4",
        mensagem:
          `Com mais de ${timesAtivos.length} jogadores de 5 estrelas, a diferença máxima entre os times deve ser de 1.`,
      });
    }
  }

  // PRD 9.5: Quem joga na linha (cadastrado como linha) precisa ter estrelas cadastradas (membro pelo ADM; convidado pelo ADM ou Fiscal)
  const semEstrelasNaLinha = alocacoes.filter(
    (a) =>
      a.papel === "linha" &&
      a.posicao !== "goleiro" &&
      (a.estrelas === null || a.estrelas < 1 || a.estrelas > 5),
  );
  if (semEstrelasNaLinha.length > 0) {
    const temConvidadoSemEstrelas = semEstrelasNaLinha.some((a) => a.ehConvidado);
    violacoes.push({
      codigo: "ESTRELAS",
      mensagem: temConvidadoSemEstrelas
        ? `${semEstrelasNaLinha.length} jogador(es) de linha ainda não possuem estrelas definidas (membros pelo ADM; convidados pelo ADM ou FISCAL).`
        : `${semEstrelasNaLinha.length} jogador(es) de linha ainda não possuem estrelas cadastradas pelo ADM.`,
    });
  }

  return {
    valido: violacoes.length === 0,
    violacoes,
  };
}
