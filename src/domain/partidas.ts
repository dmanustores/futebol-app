export type TimeLetra = "A" | "B" | "C";

export type RegraEmpate =
  | "sai_quem_estava_ganhando"
  | "sai_quem_entrou_por_ultimo"
  | "manual";

export type OrdemInicioPartidas = "sequencial" | "aleatorio";

export interface ConfigPartidas {
  tempo_partida_minutos: number; // padrão 10
  limite_gols: number | null; // padrão 2 (null = sem limite)
  regra_empate: RegraEmpate; // padrão sai_quem_estava_ganhando
  ordem_inicio_partidas: OrdemInicioPartidas; // padrão sequencial (Time A x Time B)
}

export const CONFIG_PARTIDAS_PADRAO: ConfigPartidas = {
  tempo_partida_minutos: 10,
  limite_gols: 2,
  regra_empate: "sai_quem_estava_ganhando",
  ordem_inicio_partidas: "sequencial",
};

export function extrairConfigPartidas(raw: unknown): ConfigPartidas {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const tempo =
    typeof obj.tempo_partida_minutos === "number" &&
    Number.isInteger(obj.tempo_partida_minutos) &&
    obj.tempo_partida_minutos >= 1 &&
    obj.tempo_partida_minutos <= 60
      ? obj.tempo_partida_minutos
      : CONFIG_PARTIDAS_PADRAO.tempo_partida_minutos;

  let limiteGols: number | null = CONFIG_PARTIDAS_PADRAO.limite_gols;
  if (obj.limite_gols === null || obj.limite_gols === 0) {
    limiteGols = null;
  } else if (
    typeof obj.limite_gols === "number" &&
    Number.isInteger(obj.limite_gols) &&
    obj.limite_gols >= 1 &&
    obj.limite_gols <= 20
  ) {
    limiteGols = obj.limite_gols;
  }

  const regra: RegraEmpate =
    obj.regra_empate === "sai_quem_estava_ganhando" ||
    obj.regra_empate === "sai_quem_entrou_por_ultimo" ||
    obj.regra_empate === "manual"
      ? obj.regra_empate
      : CONFIG_PARTIDAS_PADRAO.regra_empate;

  const ordemInicio: OrdemInicioPartidas =
    obj.ordem_inicio_partidas === "aleatorio" ? "aleatorio" : "sequencial";

  return {
    tempo_partida_minutos: tempo,
    limite_gols: limiteGols,
    regra_empate: regra,
    ordem_inicio_partidas: ordemInicio,
  };
}

/**
 * Define o confronto inicial da 1ª partida do dia:
 * - 'sequencial': sempre Time A × Time B.
 * - 'aleatorio': sorteia de forma determinística pelo ID do jogo entre A×B, A×C e B×C.
 */
export function sugerirConfrontoInicial(
  ordem: OrdemInicioPartidas,
  semente: string,
): { time_casa: TimeLetra; time_visitante: TimeLetra } {
  if (ordem !== "aleatorio") {
    return { time_casa: "A", time_visitante: "B" };
  }
  const pares: Array<[TimeLetra, TimeLetra]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "C"],
  ];
  let hash = 0;
  for (let i = 0; i < semente.length; i += 1) {
    hash = (hash * 31 + semente.charCodeAt(i)) >>> 0;
  }
  const [time_casa, time_visitante] = pares[hash % pares.length];
  return { time_casa, time_visitante };
}

export function obterTerceiroTime(a: TimeLetra, b: TimeLetra): TimeLetra {
  const todos: TimeLetra[] = ["A", "B", "C"];
  return todos.find((t) => t !== a && t !== b) ?? "C";
}

export interface ResultadoEncerramentoPartida {
  vencedor: TimeLetra | "empate";
  quemFica: TimeLetra;
  quemSai: TimeLetra;
  proximoCasa: TimeLetra;
  proximoVisitante: TimeLetra;
  proximoDefensor: TimeLetra;
}

/**
 * Calcula o resultado da partida e quem entra na próxima.
 * - Empate NÃO contabiliza vitória (`vencedor = 'empate'`).
 * - Na regra padrão (`sai_quem_estava_ganhando`), se empatar, sai o time defensor
 *   (quem veio de vitória / estava há mais tempo em quadra) e fica o desafiante.
 */
export function decidirProximaPartida(params: {
  timeCasa: TimeLetra;
  timeVisitante: TimeLetra;
  golsCasa: number;
  golsVisitante: number;
  timeDefensor: TimeLetra | null;
  regraEmpate: RegraEmpate;
  quemSaiManual?: TimeLetra | null;
}): ResultadoEncerramentoPartida {
  const {
    timeCasa,
    timeVisitante,
    golsCasa,
    golsVisitante,
    timeDefensor,
    regraEmpate,
    quemSaiManual,
  } = params;

  const terceiro = obterTerceiroTime(timeCasa, timeVisitante);

  if (golsCasa > golsVisitante) {
    return {
      vencedor: timeCasa,
      quemFica: timeCasa,
      quemSai: timeVisitante,
      proximoCasa: timeCasa,
      proximoVisitante: terceiro,
      proximoDefensor: timeCasa,
    };
  }

  if (golsVisitante > golsCasa) {
    return {
      vencedor: timeVisitante,
      quemFica: timeVisitante,
      quemSai: timeCasa,
      proximoCasa: timeVisitante,
      proximoVisitante: terceiro,
      proximoDefensor: timeVisitante,
    };
  }

  // Empate: não contabiliza vitória para nenhum dos dois
  let quemSai: TimeLetra;
  if (
    quemSaiManual &&
    (quemSaiManual === timeCasa || quemSaiManual === timeVisitante)
  ) {
    quemSai = quemSaiManual;
  } else if (regraEmpate === "sai_quem_estava_ganhando") {
    if (timeDefensor === timeCasa || timeDefensor === timeVisitante) {
      quemSai = timeDefensor;
    } else {
      // Primeira partida do dia sem defensor prévio: sai o time da casa por padrão
      quemSai = timeCasa;
    }
  } else if (regraEmpate === "sai_quem_entrou_por_ultimo") {
    if (timeDefensor === timeCasa) {
      quemSai = timeVisitante;
    } else if (timeDefensor === timeVisitante) {
      quemSai = timeCasa;
    } else {
      quemSai = timeVisitante;
    }
  } else {
    quemSai = timeCasa;
  }

  const quemFica = quemSai === timeCasa ? timeVisitante : timeCasa;

  return {
    vencedor: "empate",
    quemFica,
    quemSai,
    proximoCasa: quemFica,
    proximoVisitante: terceiro,
    proximoDefensor: quemFica,
  };
}

export interface LinhaClassificacao {
  time: TimeLetra;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  golsPro: number;
  golsContra: number;
  saldo: number;
}

export interface LinhaRankingJogador {
  inscricaoId: string;
  apelido: string;
  time: TimeLetra | null;
  gols: number;
  assistencias: number;
}

export function calcularClassificacaoDia(
  partidasEncerradas: Array<{
    time_casa: TimeLetra;
    time_visitante: TimeLetra;
    gols_casa: number;
    gols_visitante: number;
    vencedor: TimeLetra | "empate" | null;
  }>,
): LinhaClassificacao[] {
  const mapa: Record<TimeLetra, LinhaClassificacao> = {
    A: { time: "A", jogos: 0, vitorias: 0, empates: 0, derrotas: 0, golsPro: 0, golsContra: 0, saldo: 0 },
    B: { time: "B", jogos: 0, vitorias: 0, empates: 0, derrotas: 0, golsPro: 0, golsContra: 0, saldo: 0 },
    C: { time: "C", jogos: 0, vitorias: 0, empates: 0, derrotas: 0, golsPro: 0, golsContra: 0, saldo: 0 },
  };

  for (const p of partidasEncerradas) {
    const casa = mapa[p.time_casa];
    const vis = mapa[p.time_visitante];
    casa.jogos += 1;
    vis.jogos += 1;
    casa.golsPro += p.gols_casa;
    casa.golsContra += p.gols_visitante;
    vis.golsPro += p.gols_visitante;
    vis.golsContra += p.gols_casa;

    if (p.gols_casa > p.gols_visitante) {
      casa.vitorias += 1;
      vis.derrotas += 1;
    } else if (p.gols_visitante > p.gols_casa) {
      vis.vitorias += 1;
      casa.derrotas += 1;
    } else {
      // Empate não soma vitória
      casa.empates += 1;
      vis.empates += 1;
    }
  }

  const lista = Object.values(mapa).map((l) => ({
    ...l,
    saldo: l.golsPro - l.golsContra,
  }));

  return lista.sort((a, b) => {
    if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
    if (b.saldo !== a.saldo) return b.saldo - a.saldo;
    return b.golsPro - a.golsPro;
  });
}

export function calcularRankingJogadores(
  eventos: Array<{
    tipo: "gol" | "gol_contra";
    autor_inscricao_id: string | null;
    assistencia_inscricao_id: string | null;
  }>,
  jogadores: Array<{ inscricaoId: string; apelido: string; time: TimeLetra | null }>,
): LinhaRankingJogador[] {
  const mapa = new Map<string, LinhaRankingJogador>();
  const infoMap = new Map(jogadores.map((j) => [j.inscricaoId, j]));

  const garantir = (id: string) => {
    let item = mapa.get(id);
    if (!item) {
      const info = infoMap.get(id);
      item = {
        inscricaoId: id,
        apelido: info?.apelido ?? "Jogador",
        time: info?.time ?? null,
        gols: 0,
        assistencias: 0,
      };
      mapa.set(id, item);
    }
    return item;
  };

  for (const ev of eventos) {
    if (ev.tipo === "gol" && ev.autor_inscricao_id) {
      garantir(ev.autor_inscricao_id).gols += 1;
    }
    if (ev.assistencia_inscricao_id) {
      garantir(ev.assistencia_inscricao_id).assistencias += 1;
    }
  }

  return Array.from(mapa.values())
    .filter((j) => j.gols > 0 || j.assistencias > 0)
    .sort((a, b) => {
      if (b.gols !== a.gols) return b.gols - a.gols;
      return b.assistencias - a.assistencias;
    });
}

function normalizarTextoVoz(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ComandoVozInterpretado {
  tipo: "gol" | "gol_contra";
  autorInscricaoId: string | null;
  assistenciaInscricaoId: string | null;
  timeBeneficiado: TimeLetra | null;
}

/**
 * Interpreta comandos falados em pt-BR no microfone:
 * Ex.: "gol do Magoo", "gol do Magoo assistência do João", "gol contra do Pedro"
 */
export function interpretarComandoVoz(
  textoFalado: string,
  jogadoresEmQuadra: Array<{
    inscricaoId: string;
    apelido: string;
    time: TimeLetra;
  }>,
  timeCasa: TimeLetra,
  timeVisitante: TimeLetra,
  nomesTimes?: Partial<Record<TimeLetra, { nome: string }>> | null,
): ComandoVozInterpretado | null {
  const norm = normalizarTextoVoz(textoFalado);
  if (!norm.includes("gol")) return null;

  const isContra = norm.includes("gol contra");
  const partes = norm.split(/\bassistencia\b|\bpasse\b/);
  const trechoGol = partes[0] ?? "";
  const trechoAssist = partes[1] ?? "";

  const normalizarFonetico = (texto: string): string =>
    normalizarTextoVoz(texto)
      .replace(/ph/g, "f")
      .replace(/y/g, "i")
      .replace(/w/g, "v")
      .replace(/ch/g, "x")
      .replace(/\bh/g, "")
      .replace(/(.)\1+/g, "$1");

  const distanciaEdicao = (a: string, b: string): number => {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const prev = Array.from({ length: n + 1 }, (_, j) => j);
    const curr = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= m; i += 1) {
      curr[0] = i;
      for (let j = 1; j <= n; j += 1) {
        const custo = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + custo);
      }
      for (let j = 0; j <= n; j += 1) prev[j] = curr[j];
    }
    return prev[n];
  };

  const PALAVRAS_IGNORADAS = new Set([
    "gol",
    "gols",
    "contra",
    "do",
    "da",
    "de",
    "dos",
    "das",
    "pro",
    "pra",
    "para",
    "o",
    "a",
    "no",
    "na",
    "com",
    "time",
    "assistencia",
    "passe",
    "foi",
    "marcou",
    "fez",
  ]);

  const encontrarJogador = (trecho: string) => {
    if (!trecho) return null;
    // 1) Prioriza match exato (apelidos mais longos primeiro)
    const ordenados = [...jogadoresEmQuadra].sort(
      (a, b) => b.apelido.length - a.apelido.length,
    );
    for (const j of ordenados) {
      const ap = normalizarTextoVoz(j.apelido);
      if (ap.length >= 2 && trecho.includes(ap)) {
        return j;
      }
    }

    // 2) Normalização fonética (ex.: "mago" -> "Magoo", "rafa" -> "Rapha")
    const trechoFon = normalizarFonetico(trecho);
    for (const j of ordenados) {
      const apFon = normalizarFonetico(j.apelido);
      if (apFon.length >= 3 && trechoFon.includes(apFon)) {
        return j;
      }
    }

    // 3) Matching aproximado por distância de edição sem ambiguidade
    //    (ex.: reconhecimento do iPhone ouvindo "mano" para "Magoo" ou "chiva" para "Chiba")
    const tokensFalados = trechoFon
      .split(" ")
      .filter((t) => t.length >= 3 && !PALAVRAS_IGNORADAS.has(t));
    if (tokensFalados.length === 0) return null;

    let melhor: (typeof jogadoresEmQuadra)[number] | null = null;
    let melhorDist = Number.POSITIVE_INFINITY;
    let empate = false;

    for (const j of ordenados) {
      const partesApelido = normalizarFonetico(j.apelido)
        .split(" ")
        .filter((p) => p.length >= 3);
      if (partesApelido.length === 0) continue;

      let distMinJogador = Number.POSITIVE_INFINITY;
      for (const tok of tokensFalados) {
        for (const parte of partesApelido) {
          const maxLen = Math.max(tok.length, parte.length);
          const limite = maxLen >= 7 ? 2 : maxLen >= 4 ? 1 : 0;
          if (limite === 0) continue;
          const d = distanciaEdicao(tok, parte);
          if (d <= limite && d < distMinJogador) {
            distMinJogador = d;
          }
        }
      }

      if (distMinJogador < melhorDist) {
        melhorDist = distMinJogador;
        melhor = j;
        empate = false;
      } else if (distMinJogador === melhorDist && melhor !== null) {
        empate = true;
      }
    }

    return empate ? null : melhor;
  };

  const autor = encontrarJogador(trechoGol);
  const assist = encontrarJogador(trechoAssist);

  let timeBeneficiado: TimeLetra | null = null;
  if (autor) {
    timeBeneficiado = isContra
      ? autor.time === timeCasa
        ? timeVisitante
        : timeCasa
      : autor.time;
  } else {
    // Tenta casar pelo nome da cor/colete configurado para os times em quadra
    for (const letra of [timeCasa, timeVisitante] as const) {
      const nomeCustom = nomesTimes?.[letra]?.nome;
      if (nomeCustom) {
        const normNome = normalizarTextoVoz(nomeCustom);
        if (normNome.length >= 2 && trechoGol.includes(normNome)) {
          timeBeneficiado = letra;
          break;
        }
      }
    }

    if (!timeBeneficiado) {
      if (trechoGol.includes("time a")) {
        timeBeneficiado = "A";
      } else if (trechoGol.includes("time b")) {
        timeBeneficiado = "B";
      } else if (trechoGol.includes("time c")) {
        timeBeneficiado = "C";
      }
    }
  }

  return {
    tipo: isContra ? "gol_contra" : "gol",
    autorInscricaoId: autor?.inscricaoId ?? null,
    assistenciaInscricaoId:
      assist && assist.inscricaoId !== autor?.inscricaoId
        ? assist.inscricaoId
        : null,
    timeBeneficiado,
  };
}

export function gerarTextoResumoPartidas(params: {
  grupoNome: string;
  classificacao: LinhaClassificacao[];
  ranking: LinhaRankingJogador[];
  totalPartidas: number;
  nomesTimes?: Partial<Record<TimeLetra, { nome: string }>> | null;
}): string {
  const nomeDoTime = (letra: TimeLetra) => {
    const custom = params.nomesTimes?.[letra]?.nome?.trim();
    if (!custom) return `Time ${letra}`;
    return /^time\s+/i.test(custom) ? custom : `Time ${custom}`;
  };

  const linhas: string[] = [
    `⚽ Resultado final — ${params.grupoNome} (${params.totalPartidas} partidas)`,
    "",
    "🏆 Classificação (Vitórias / Empates / Derrotas):",
  ];

  for (const c of params.classificacao) {
    linhas.push(
      `• ${nomeDoTime(c.time)}: ${c.vitorias}V ${c.empates}E ${c.derrotas}D`,
    );
  }

  if (params.ranking.length > 0) {
    linhas.push("", "🔥 Artilharia e assistências:");
    for (const j of params.ranking.slice(0, 8)) {
      const partes = [];
      if (j.gols > 0) partes.push(`${j.gols} gol${j.gols > 1 ? "s" : ""}`);
      if (j.assistencias > 0)
        partes.push(
          `${j.assistencias} assist.${j.assistencias > 1 ? "" : ""}`,
        );
      linhas.push(`• ${j.apelido}: ${partes.join(" · ")}`);
    }
  }

  return linhas.join("\n");
}
