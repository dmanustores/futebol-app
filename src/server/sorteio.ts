import "server-only";
import { ehStatusPagamentoRegular } from "@/src/domain/pagamento";
import { ehSuplenteRebaixadoNaoPago } from "@/src/domain/inscricao";
import { gerarSorteioAutomatico } from "@/src/domain/sorteio/gerar";
import { calcularPenalidades } from "@/src/domain/sorteio/penalidades";
import {
  avaliarAlertaRepeticao,
  calcularIndiceRepeticao,
  type ParReferencia,
} from "@/src/domain/sorteio/repeticao";
import {
  calcularCotaSorteiosAutomaticos,
  extrairConfigSorteio,
  TODOS_TIMES,
  type AlocacaoSorteio,
  type JogadorSorteio,
  type TimeLetra,
} from "@/src/domain/sorteio/tipos";
import {
  formatarResponsaveisPermissao,
  obterVisibilidadePapeisPermissao,
} from "@/src/domain/permissoes";
import { validarRegrasDuras } from "@/src/domain/sorteio/validar";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { jsonErro, obterPermissoesDoGrupo } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import {
  criarAvisoENotificar,
  obterFiscaisEAdmsDoGrupo,
} from "@/src/server/notificacoes";

/**
 * Busca os 2 últimos sorteios confirmados de jogos anteriores do mesmo grupo
 * para calcular o índice de repetição (semana anterior e retrasada).
 */
export async function obterReferenciasRepeticao(
  grupoId: string,
  jogoAtualId: string,
): Promise<{ anterior: ParReferencia[]; retrasada: ParReferencia[] }> {
  const db = getDb();

  const { data: sorteiosAnteriores } = await db
    .from("sorteios")
    .select("id, jogo_id, jogos!inner(grupo_id, data_hora)")
    .eq("jogos.grupo_id", grupoId)
    .neq("jogo_id", jogoAtualId)
    .eq("status", "confirmado")
    .order("confirmado_em", { ascending: false })
    .limit(2);

  if (!sorteiosAnteriores || sorteiosAnteriores.length === 0) {
    return { anterior: [], retrasada: [] };
  }

  const carregarPares = async (sorteioId: string): Promise<ParReferencia[]> => {
    const { data } = await db
      .from("sorteio_alocacoes")
      .select("time, inscricoes!inner(membro_id)")
      .eq("sorteio_id", sorteioId);

    return (data ?? [])
      .map<ParReferencia | null>((row) => {
        const insc = Array.isArray(row.inscricoes)
          ? row.inscricoes[0]
          : row.inscricoes;
        if (!insc?.membro_id) return null;
        return {
          membroId: insc.membro_id as string,
          time: row.time as ParReferencia["time"],
        };
      })
      .filter((p): p is ParReferencia => p !== null);
  };

  const [anterior, retrasada] = await Promise.all([
    carregarPares(sorteiosAnteriores[0].id),
    sorteiosAnteriores[1]
      ? carregarPares(sorteiosAnteriores[1].id)
      : Promise.resolve([] as ParReferencia[]),
  ]);

  return { anterior, retrasada };
}

/**
 * Carrega todos os titulares ativos do jogo com estrelas e status de pagamento.
 * Convidados entram sem estrelas (null) até ADM ou Fiscal definir (1 a 5).
 */
export async function obterTitularesParaSorteio(jogoId: string) {
  const { data } = await getDb()
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, convidado_nome, convidado_estrelas, ordem, posicao, status_pagamento, membro:membros!inscricoes_membro_id_fkey(apelido, estrelas)",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("tipo", "titular")
    .order("ordem", { ascending: true });

  return (data ?? []).map((r) => {
    const m = Array.isArray(r.membro) ? r.membro[0] : r.membro;
    const ehConvidado = Boolean(r.eh_convidado);
    const posicao = r.posicao as "linha" | "goleiro";
    return {
      inscricaoId: r.id as string,
      membroId: (r.membro_id as string | null) ?? `convidado:${r.id}`,
      apelido: ehConvidado
        ? ((r.convidado_nome as string | null) ?? "Convidado")
        : ((m?.apelido as string | null) ?? "Jogador"),
      posicao,
      estrelas:
        posicao === "goleiro"
          ? null
          : ehConvidado
            ? ((r.convidado_estrelas as number | null) ?? null)
            : ((m?.estrelas as number | null) ?? null),
      ehConvidado,
      status_pagamento: r.status_pagamento as string,
    };
  });
}

export async function contarSuplentesElegiveisParaSorteio(jogoId: string) {
  const { data } = await getDb()
    .from("inscricoes")
    .select("prazo_pagamento, status_pagamento")
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("tipo", "suplente");

  return (data ?? []).filter(
    (s) =>
      !ehSuplenteRebaixadoNaoPago({
        prazo_pagamento: (s.prazo_pagamento as string | null) ?? null,
        status_pagamento:
          (s.status_pagamento as "pendente" | "pago" | "local" | "contestado") ??
          "pendente",
      }),
  ).length;
}

/**
 * Carrega convidados ativos na fila de suplentes para que ADM ou Fiscal
 * já possam definir estrelas antes mesmo de uma eventual promoção.
 */
export async function obterSuplentesConvidadosParaSorteio(jogoId: string) {
  const { data } = await getDb()
    .from("inscricoes")
    .select(
      "id, convidado_nome, convidado_estrelas, ordem, posicao, status_pagamento",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("tipo", "suplente")
    .eq("eh_convidado", true)
    .order("ordem", { ascending: true });

  return (data ?? []).map((r) => {
    const posicao = r.posicao as "linha" | "goleiro";
    return {
      inscricaoId: r.id as string,
      apelido: (r.convidado_nome as string | null) ?? "Convidado",
      posicao,
      estrelas:
        posicao === "goleiro"
          ? null
          : ((r.convidado_estrelas as number | null) ?? null),
      status_pagamento: r.status_pagamento as string,
    };
  });
}

export interface SorteioRegistroParaAvaliacao {
  id: string;
  jogo_id: string;
  grupo_id: string;
  versao: number;
  tipo: "automatico" | "manual";
  status: string;
  permitir_incompleto: boolean;
  goleiros_fixos?: boolean;
  justificativa_repeticao: string | null;
  confirmado_em: string | null;
}

export function avaliarSorteioEmMemoria(params: {
  sorteio: SorteioRegistroParaAvaliacao;
  titulares: Awaited<ReturnType<typeof obterTitularesParaSorteio>>;
  mapaTitular?: Map<
    string,
    Awaited<ReturnType<typeof obterTitularesParaSorteio>>[number]
  >;
  alocRows: Array<{ inscricao_id: string; time: string; papel: string }>;
  refs: { anterior: ParReferencia[]; retrasada: ParReferencia[] };
  configSorteio: ReturnType<typeof extrairConfigSorteio>;
}) {
  const { sorteio, titulares, alocRows, refs, configSorteio } = params;
  const mapaTitular =
    params.mapaTitular ?? new Map(titulares.map((t) => [t.inscricaoId, t]));

  const alocacoes: AlocacaoSorteio[] = alocRows
    .filter((a) => mapaTitular.has(a.inscricao_id))
    .map((a) => {
      const t = mapaTitular.get(a.inscricao_id)!;
      return {
        inscricaoId: a.inscricao_id,
        membroId: t.membroId,
        time: a.time as AlocacaoSorteio["time"],
        papel: a.papel as "goleiro" | "linha",
        posicao: t.posicao,
        estrelas: t.estrelas,
        ehConvidado: t.ehConvidado,
      };
    });

  const goleirosFixos =
    Boolean(sorteio.goleiros_fixos) ||
    alocacoes.some((a) => a.time === "FIXO");

  const repAnterior = calcularIndiceRepeticao(alocacoes, refs.anterior);
  const repRetrasada = calcularIndiceRepeticao(alocacoes, refs.retrasada);
  const alertaRepeticao = avaliarAlertaRepeticao(
    repAnterior.indicePercentual,
    repRetrasada.indicePercentual,
    configSorteio.limiteRepeticao,
  );

  const jogadoresPorTime = configSorteio.jogadoresLinhaPorTime + 1;
  const validacaoDura = validarRegrasDuras(alocacoes, {
    permitirIncompleto: Boolean(sorteio.permitir_incompleto),
    jogadoresPorTime,
    jogadoresLinhaPorTime: configSorteio.jogadoresLinhaPorTime,
    quantidadeTimes: configSorteio.quantidadeTimes,
    goleirosFixos,
  });
  const penalidades = calcularPenalidades(
    alocacoes,
    repAnterior.indicePercentual,
    configSorteio,
  );

  return {
    sorteio: {
      id: sorteio.id,
      jogo_id: sorteio.jogo_id,
      grupo_id: sorteio.grupo_id,
      versao: sorteio.versao,
      tipo: sorteio.tipo,
      status: sorteio.status,
      permitir_incompleto: Boolean(sorteio.permitir_incompleto),
      goleiros_fixos: goleirosFixos,
      justificativa_repeticao: sorteio.justificativa_repeticao,
      confirmado_em: sorteio.confirmado_em,
      indice_repeticao: repAnterior.indicePercentual,
      penalidade_total: penalidades.total,
      quantidade_times: configSorteio.quantidadeTimes,
      jogadores_por_time: jogadoresPorTime,
    },
    titulares,
    alocacoes: alocacoes.map((a) => ({
      ...a,
      apelido: mapaTitular.get(a.inscricaoId)?.apelido ?? "",
    })),
    validacaoDura,
    penalidades,
    repeticao: {
      anterior: repAnterior,
      retrasada: repRetrasada,
      alerta: alertaRepeticao,
    },
  };
}

/**
 * Avalia um sorteio existente (regras duras, penalidades, repetição e alerta).
 */
export async function avaliarSorteioCompleto(sorteioId: string) {
  const db = getDb();
  const { data: sorteio } = await db
    .from("sorteios")
    .select(
      "id, jogo_id, versao, tipo, status, permitir_incompleto, goleiros_fixos, justificativa_repeticao, confirmado_em, jogos!inner(grupo_id, data_hora, grupos!inner(config))",
    )
    .eq("id", sorteioId)
    .maybeSingle();

  if (!sorteio) return null;

  const jogo = Array.isArray(sorteio.jogos) ? sorteio.jogos[0] : sorteio.jogos;
  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const configSorteio = extrairConfigSorteio(grupo?.config);

  const [titulares, alocRes, refs] = await Promise.all([
    obterTitularesParaSorteio(sorteio.jogo_id),
    db
      .from("sorteio_alocacoes")
      .select("id, inscricao_id, time, papel")
      .eq("sorteio_id", sorteioId),
    obterReferenciasRepeticao(jogo.grupo_id, sorteio.jogo_id),
  ]);

  const avaliacao = avaliarSorteioEmMemoria({
    sorteio: {
      id: sorteio.id,
      jogo_id: sorteio.jogo_id,
      grupo_id: jogo.grupo_id as string,
      versao: sorteio.versao,
      tipo: sorteio.tipo as "automatico" | "manual",
      status: sorteio.status,
      permitir_incompleto: Boolean(sorteio.permitir_incompleto),
      goleiros_fixos: Boolean(sorteio.goleiros_fixos),
      justificativa_repeticao: sorteio.justificativa_repeticao as string | null,
      confirmado_em: sorteio.confirmado_em as string | null,
    },
    titulares,
    alocRows: (alocRes.data ?? []) as Array<{
      inscricao_id: string;
      time: string;
      papel: string;
    }>,
    refs,
    configSorteio,
  });

  // Atualiza métricas no registro do sorteio
  await db
    .from("sorteios")
    .update({
      indice_repeticao: avaliacao.sorteio.indice_repeticao,
      penalidade_total: avaliacao.sorteio.penalidade_total,
    })
    .eq("id", sorteioId);

  return avaliacao;
}

/**
 * PRD 9.9:
 * Se um titular entra ou sai depois da confirmação do sorteio,
 * o sorteio confirmado passa automaticamente para `desatualizado`.
 */
export async function marcarSorteioDesatualizadoSeConfirmado(
  jogoId: string,
  grupoId: string,
  usuarioId?: string | null,
): Promise<boolean> {
  const db = getDb();
  const { data: atualizados } = await db
    .from("sorteios")
    .update({ status: "desatualizado" })
    .eq("jogo_id", jogoId)
    .eq("status", "confirmado")
    .select("id");

  if (!atualizados || atualizados.length === 0) return false;

  await executarEmBackground("SORTEIO_DESATUALIZADO", async () => {
    await Promise.all([
      ...atualizados.map((s) =>
        registrarLog({
          grupoId,
          usuarioId: usuarioId ?? null,
          acao: "sorteio_desatualizado",
          entidade: "sorteios",
          entidadeId: s.id,
          antes: { status: "confirmado" },
          depois: { status: "desatualizado" },
        }),
      ),
      Promise.all([
        obterFiscaisEAdmsDoGrupo(grupoId),
        obterPermissoesDoGrupo(grupoId),
      ]).then(([fiscaisAdms, permissoesGrupo]) => {
        const visSorteio = obterVisibilidadePapeisPermissao(
          permissoesGrupo,
          "sorteio.gerenciar",
        );
        const responsaveis = formatarResponsaveisPermissao(visSorteio);
        return criarAvisoENotificar({
          grupoId,
          tipo: "sorteio_desatualizado",
          texto: `⚠️ O sorteio ficou desatualizado após alteração na lista de titulares. ${responsaveis} precisa revisar os times.`,
          tituloPush: "Sorteio desatualizado",
          urlPush: `/gestao/sorteio?grupoId=${grupoId}`,
          destinatariosUsuarioIds: fiscaisAdms,
        });
      }),
    ]);
  });

  return true;
}

export type TitularSorteio = JogadorSorteio & { status_pagamento: string };

export interface ResumoTimeLog {
  somaEstrelas: number;
  jogadores: Array<{
    apelido: string;
    papel: "goleiro" | "linha";
    estrelas: number | null;
  }>;
}

/**
 * Monta snapshot estruturado dos 3 times (A, B, C) para auditoria nos logs.
 */
export function montarResumoTimesParaLog(
  alocacoes: Array<{
    time: AlocacaoSorteio["time"];
    papel: "goleiro" | "linha";
    estrelas: number | null;
    apelido?: string;
    inscricaoId?: string;
  }>,
  mapaApelidos?: Map<string, string>,
): Record<TimeLetra, ResumoTimeLog> & { FIXO?: ResumoTimeLog } {
  const resumo: Record<TimeLetra, ResumoTimeLog> & { FIXO?: ResumoTimeLog } = {
    A: { somaEstrelas: 0, jogadores: [] },
    B: { somaEstrelas: 0, jogadores: [] },
    C: { somaEstrelas: 0, jogadores: [] },
    D: { somaEstrelas: 0, jogadores: [] },
  };

  for (const letra of TODOS_TIMES) {
    const lista = alocacoes
      .filter((a) => a.time === letra)
      .sort((a, b) =>
        a.papel === b.papel ? 0 : a.papel === "goleiro" ? -1 : 1,
      );

    let soma = 0;
    const jogadores = lista.map((j) => {
      if (j.papel === "linha" && typeof j.estrelas === "number") {
        soma += j.estrelas;
      }
      const apelido =
        j.apelido ||
        (j.inscricaoId ? mapaApelidos?.get(j.inscricaoId) : undefined) ||
        "Jogador";
      return {
        apelido,
        papel: j.papel,
        estrelas: j.papel === "linha" ? j.estrelas : null,
      };
    });

    resumo[letra] = { somaEstrelas: soma, jogadores };
  }

  const fixos = alocacoes.filter((a) => a.time === "FIXO");
  if (fixos.length > 0) {
    resumo.FIXO = {
      somaEstrelas: 0,
      jogadores: fixos.map((j) => ({
        apelido:
          j.apelido ||
          (j.inscricaoId ? mapaApelidos?.get(j.inscricaoId) : undefined) ||
          "Goleiro",
        papel: j.papel,
        estrelas: null,
      })),
    };
  }

  return resumo;
}

export async function gerarESalvarSorteioAutomaticoJogo(params: {
  jogoId: string;
  grupoId: string;
  grupoConfig: unknown;
  usuarioId: string | null;
  origem: "painel_gestao" | "automatico_16h30";
  titularesPreCarregados?: Awaited<ReturnType<typeof obterTitularesParaSorteio>>;
  incluirAvaliacao?: boolean;
  permitirIncompleto?: boolean;
  goleirosFixos?: boolean;
  agendarLog?: (tarefa: () => Promise<void>) => void;
}) {
  const {
    jogoId,
    grupoId,
    grupoConfig,
    usuarioId,
    origem,
    titularesPreCarregados,
    incluirAvaliacao = true,
    permitirIncompleto = false,
    goleirosFixos = false,
    agendarLog,
  } = params;
  const db = getDb();

  const [titulares, refs, jogoCotaRes, qtdAutoRes] = await Promise.all([
    titularesPreCarregados
      ? Promise.resolve(titularesPreCarregados)
      : obterTitularesParaSorteio(jogoId),
    obterReferenciasRepeticao(grupoId, jogoId),
    db
      .from("jogos")
      .select("sorteios_auto_extras_liberados")
      .eq("id", jogoId)
      .maybeSingle(),
    db
      .from("sorteios")
      .select("id", { count: "exact", head: true })
      .eq("jogo_id", jogoId)
      .eq("tipo", "automatico"),
  ]);

  const cota = calcularCotaSorteiosAutomaticos(
    qtdAutoRes.count ?? 0,
    Boolean(jogoCotaRes.data?.sorteios_auto_extras_liberados),
  );
  if (!cota.podeSortearAutomatico) {
    if (cota.atingiuLimiteMaximo) {
      return {
        ok: false as const,
        statusHttp: 409,
        codigo: "limite_maximo_sorteios_atingido",
        erro: `Limite máximo de ${cota.limiteAtual} sorteios automáticos atingido para este jogo. Utilize a montagem manual.`,
      };
    }
    return {
      ok: false as const,
      statusHttp: 409,
      codigo: "limite_sorteios_atingido",
      erro: `Limite inicial de ${cota.limiteAtual} sorteios automáticos atingido. Você pode optar por liberar mais 2 sorteios automáticos ou seguir para a montagem manual.`,
    };
  }

  const irregulares = titulares.filter(
    (t) => !ehStatusPagamentoRegular(t.status_pagamento),
  );
  if (irregulares.length > 0) {
    return {
      ok: false as const,
      statusHttp: 409,
      codigo: "pagamento_irregular",
      erro: `Há ${irregulares.length} titular(es) com pagamento pendente ou contestado. Regularize antes de sortear.`,
    };
  }

  const configSorteio = extrairConfigSorteio(grupoConfig);
  const resultado = gerarSorteioAutomatico(titulares, refs.anterior, configSorteio, {
    permitirIncompleto,
    goleirosFixos,
  });
  if (!resultado.ok) {
    return {
      ok: false as const,
      statusHttp: 409,
      codigo: resultado.codigo,
      erro: resultado.erro,
    };
  }

  let versao = 1;
  let sorteio: { id: string } | null = null;
  let erroInsert: { code?: string } | null = null;

  for (let tentativa = 0; tentativa < 3; tentativa += 1) {
    const { data: ultimo } = await db
      .from("sorteios")
      .select("versao")
      .eq("jogo_id", jogoId)
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    versao = (ultimo?.versao ?? 0) + 1;

    const resInsert = await db
      .from("sorteios")
      .insert({
        jogo_id: jogoId,
        versao,
        tipo: "automatico",
        status: "rascunho",
        permitir_incompleto: Boolean(permitirIncompleto),
        goleiros_fixos: Boolean(goleirosFixos),
        indice_repeticao: resultado.indiceRepeticao,
        penalidade_total: resultado.penalidadeTotal,
        criado_por: usuarioId,
      })
      .select("id")
      .single();

    if (!resInsert.error && resInsert.data) {
      sorteio = resInsert.data;
      erroInsert = null;
      break;
    }

    erroInsert = resInsert.error;
    if (resInsert.error?.code !== "23505") {
      break;
    }
  }

  if (erroInsert || !sorteio) {
    return {
      ok: false as const,
      statusHttp: 500,
      codigo: "falha_banco",
      erro: "Não foi possível salvar o sorteio.",
    };
  }

  const { error: erroAloc } = await db.from("sorteio_alocacoes").insert(
    resultado.alocacoes.map((a) => ({
      sorteio_id: sorteio.id,
      inscricao_id: a.inscricaoId,
      time: a.time,
      papel: a.papel,
    })),
  );

  if (erroAloc) {
    await db.from("sorteios").delete().eq("id", sorteio.id);
    return {
      ok: false as const,
      statusHttp: 500,
      codigo: "falha_banco",
      erro: "Falha ao salvar as alocações dos times.",
    };
  }

  const mapaApelidos = new Map(titulares.map((t) => [t.inscricaoId, t.apelido]));
  const timesResumo = montarResumoTimesParaLog(resultado.alocacoes, mapaApelidos);

  const salvarLog = async () => {
    await registrarLog({
      grupoId,
      usuarioId,
      acao: "sorteio_automatico_gerado",
      entidade: "sorteios",
      entidadeId: sorteio.id,
      depois: {
        versao,
        origem,
        status: "rascunho",
        goleiros_fixos: Boolean(goleirosFixos),
        penalidade_total: resultado.penalidadeTotal,
        indice_repeticao: resultado.indiceRepeticao,
        times: timesResumo,
      },
    });
  };

  if (agendarLog) {
    agendarLog(salvarLog);
  } else {
    await salvarLog();
  }

  const avaliacao = incluirAvaliacao
    ? await avaliarSorteioCompleto(sorteio.id)
    : null;
  return {
    ok: true as const,
    sorteioId: sorteio.id,
    versao,
    avaliacao,
  };
}

/**
 * Trava de segurança: após o início de qualquer partida na rodada, o sorteio
 * não pode mais ser gerado, editado, confirmado ou alterado.
 */
export async function exigirNenhumaPartidaIniciada(jogoId: string) {
  const db = getDb();
  const [partidaRes, jogoRes] = await Promise.all([
    db
      .from("partidas")
      .select("id")
      .eq("jogo_id", jogoId)
      .limit(1)
      .maybeSingle(),
    db
      .from("jogos")
      .select("status, partidas_encerradas_em")
      .eq("id", jogoId)
      .maybeSingle(),
  ]);

  if (partidaRes.error || jogoRes.error) {
    return {
      ok: false as const,
      resposta: jsonErro("falha_banco", 500),
    };
  }

  if (
    partidaRes.data ||
    jogoRes.data?.partidas_encerradas_em ||
    jogoRes.data?.status === "encerrado"
  ) {
    return {
      ok: false as const,
      resposta: jsonErro(
        "O sorteio não pode mais ser alterado após o início da primeira partida.",
        409,
        "sorteio_bloqueado_partida_iniciada",
      ),
    };
  }

  return { ok: true as const };
}
