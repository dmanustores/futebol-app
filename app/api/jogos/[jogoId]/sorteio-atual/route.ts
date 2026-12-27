import { connection } from "next/server";
import { extrairNomesTimesJogo } from "@/src/domain/coletes";
import {
  calcularRodadaAtual,
  podeIniciarSorteioAutomatico,
} from "@/src/domain/cronograma";
import { ehStatusPagamentoRegular } from "@/src/domain/pagamento";
import { avaliarSugestaoGoleirosFixos } from "@/src/domain/sorteio/gerar";
import {
  calcularCotaSorteiosAutomaticos,
  extrairConfigSorteio,
  sanitizarAvaliacaoPorPermissao,
} from "@/src/domain/sorteio/tipos";
import {
  obterVisibilidadePapeisPermissao,
  resolverPermissoesGrupo,
  temAcessoTelaSorteio,
  temPermissaoGestao,
} from "@/src/domain/permissoes";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import {
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import {
  avaliarSorteioEmMemoria,
  contarSuplentesElegiveisParaSorteio,
  obterReferenciasRepeticao,
  obterSuplentesConvidadosParaSorteio,
  obterTitularesParaSorteio,
} from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

/**
 * GET /api/jogos/[jogoId]/sorteio-atual
 * Retorna o sorteio mais recente do jogo.
 * - Jogador comum recebe apenas sorteio confirmado/desatualizado, SEM estrelas.
 * - Fiscal/ADM/Superadmin recebe o último rascunho/confirmado + titulares com estrelas.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  try {
    await connection();
  let { jogoId } = await context.params;
  const searchParams = new URL(request.url).searchParams;
  const grupoIdParam = searchParams.get("grupoId");
  const sorteioIdParam = searchParams.get("sorteioId");
  let modoRapido = Boolean(sorteioIdParam) || searchParams.get("rapido") === "1";
  const db = getDb();

  let sessaoRes: Awaited<ReturnType<typeof exigirSessao>>;
  if (jogoId === "atual" && grupoIdParam) {
    const [tick, sessao] = await Promise.all([
      executarTickGrupo(grupoIdParam),
      exigirSessao(),
    ]);
    sessaoRes = sessao;
    if (!sessaoRes.ok) return sessaoRes.resposta;
    if (!tick.jogoId) return jsonErro("jogo_nao_encontrado", 404);
    jogoId = tick.jogoId;
    modoRapido = true;
  } else {
    sessaoRes = await exigirSessao();
    if (!sessaoRes.ok) return sessaoRes.resposta;
  }

  const { data: jogo, error } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, status, nomes_times, sorteios_auto_extras_liberados, partidas_encerradas_em, grupos!inner(nome, fuso, config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [membro] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    modoRapido ? Promise.resolve(null) : executarTickGrupo(jogo.grupo_id),
  ]);

  const auth = verificarPermissaoMembro(sessaoRes.dados, membro, "membro");
  if (!auth.ok) return auth.resposta;

  const grupo = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const grupoInfo = grupo as { nome?: string; fuso?: string; config?: unknown } | null;
  const grupoNome = grupoInfo?.nome || "";
  const fuso = grupoInfo?.fuso || "America/Sao_Paulo";
  const grupoPayload = {
    id: jogo.grupo_id,
    nome: grupoNome,
    fuso,
  };
  const limites = calcularLimitesListaGrupo(grupo?.config);
  const rodadaJogo = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fuso,
  );
  const agora = new Date();
  const horarioSorteioAutomatico = rodadaJogo.horaSorteioConfigurada;
  const horarioPrazoPagamento = rodadaJogo.horaPrazoPagamentoConfigurada;
  const dataHoraSorteioAutomatico = rodadaJogo.dataHoraSorteio.toISOString();
  const jogoPayload = {
    id: jogo.id,
    grupo_id: jogo.grupo_id,
    data_hora: jogo.data_hora,
    status: jogo.status,
    nomes_times: jogo.nomes_times,
  };
  const nomesTimes = extrairNomesTimesJogo(jogo.nomes_times);

  const permissoesGrupo = resolverPermissoesGrupo(
    (grupo?.config as Record<string, unknown> | null | undefined)?.permissoes,
  );
  const ctxPerm = {
    isSuperadmin: auth.dados.usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(auth.dados.usuario),
    papelAdm: Boolean(auth.dados.membro?.papel_adm),
    papelFiscal: Boolean(auth.dados.membro?.papel_fiscal),
    permissoes: permissoesGrupo,
  };

  const podeGestao = temPermissaoGestao(ctxPerm, "sorteio.gerenciar");
  const podeAcessoTela = temAcessoTelaSorteio(ctxPerm);
  const podeGerarSorteio = podeGestao;
  const podeConfirmarOuExtras = podeGestao;
  const podeVerEstrelas = temPermissaoGestao(ctxPerm, "sort.ver_estrelas");
  const podeEstrelasConvidado = temPermissaoGestao(ctxPerm, "sort.estrelas_jogo");
  const podeEditarColetes = temPermissaoGestao(ctxPerm, "col.gerenciar");
  const podeExcluirColetes = podeEditarColetes;
  const podeLiberarIncompleto = podeGestao;

  const visibilidadeTela = obterVisibilidadePapeisPermissao(
    permissoesGrupo,
    "sorteio.gerenciar",
  );
  const admVerTela = visibilidadeTela.adm;
  const fiscalVerTela = visibilidadeTela.fiscal;

  if (!podeAcessoTela) {
    const { data: ultimo } = await db
      .from("sorteios")
      .select(
        "id, jogo_id, versao, tipo, status, permitir_incompleto, goleiros_fixos, justificativa_repeticao, indice_repeticao, penalidade_total, confirmado_em, sorteio_alocacoes(inscricao_id, time, papel, inscricoes!inner(membro_id, eh_convidado, convidado_nome, membros!inscricoes_membro_id_fkey(apelido)))",
      )
      .eq("jogo_id", jogoId)
      .in("status", ["confirmado", "desatualizado"])
      .order("versao", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!ultimo) {
      return jsonOk({
        grupo: grupoPayload,
        jogo: jogoPayload,
        nomesTimes,
        limites,
        permissoes: {
          podeGestao: false,
          visibilidadeTela,
        },
        sorteio: null,
        alocacoes: [],
      });
    }

    const alocRows = Array.isArray(ultimo.sorteio_alocacoes)
      ? ultimo.sorteio_alocacoes
      : [];

    const alocacoes = alocRows.map((row) => {
      const insc = Array.isArray(row.inscricoes)
        ? row.inscricoes[0]
        : row.inscricoes;
      const membroRel = insc?.membros
        ? Array.isArray(insc.membros)
          ? insc.membros[0]
          : insc.membros
        : null;
      const apelido = insc?.eh_convidado
        ? `${insc.convidado_nome || "Convidado"} (conv.)`
        : membroRel?.apelido || "Jogador";
      return {
        inscricaoId: row.inscricao_id as string,
        membroId: (insc?.membro_id as string | null) ?? null,
        apelido,
        time: row.time as string,
        papel: row.papel as string,
      };
    });

    return jsonOk({
      grupo: grupoPayload,
      jogo: jogoPayload,
      nomesTimes,
      limites,
      permissoes: {
        podeGestao: false,
        visibilidadeTela,
      },
      sorteio: {
        id: ultimo.id,
        jogo_id: ultimo.jogo_id,
        grupo_id: jogo.grupo_id,
        versao: ultimo.versao,
        tipo: ultimo.tipo,
        status: ultimo.status,
        permitir_incompleto: Boolean(ultimo.permitir_incompleto),
        goleiros_fixos: Boolean(ultimo.goleiros_fixos),
        justificativa_repeticao: ultimo.justificativa_repeticao,
        indice_repeticao: ultimo.indice_repeticao ?? 0,
        penalidade_total: ultimo.penalidade_total ?? 0,
        confirmado_em: ultimo.confirmado_em,
      },
      alocacoes,
    });
  }

  const { data: todosSorteios } = await db
    .from("sorteios")
    .select(
      "id, versao, tipo, status, manual_finalizado, permitir_incompleto, goleiros_fixos, justificativa_repeticao, indice_repeticao, penalidade_total, criado_em, confirmado_em",
    )
    .eq("jogo_id", jogoId)
    .order("versao", { ascending: true });

  const listaSorteios = todosSorteios ?? [];
  const listaSorteiosVisiveis = listaSorteios.filter(
    (s) =>
      s.tipo === "automatico" ||
      s.status === "confirmado" ||
      s.status === "desatualizado" ||
      (Boolean(s.manual_finalizado) && s.status !== "substituido"),
  );
  const sorteioAlvo =
    (sorteioIdParam
      ? listaSorteios.find((s) => s.id === sorteioIdParam)
      : undefined) ??
    listaSorteiosVisiveis[listaSorteiosVisiveis.length - 1] ??
    null;

  const idsParaDetalhar = Array.from(
    new Set([
      ...listaSorteiosVisiveis.map((s) => s.id),
      ...(sorteioAlvo ? [sorteioAlvo.id] : []),
    ]),
  );

  const [titulares, suplentesConvidados, suplentesElegiveis, refs, alocRes, partidaRes] =
    await Promise.all([
      obterTitularesParaSorteio(jogoId),
      obterSuplentesConvidadosParaSorteio(jogoId),
      contarSuplentesElegiveisParaSorteio(jogoId),
      idsParaDetalhar.length > 0
        ? obterReferenciasRepeticao(jogo.grupo_id, jogoId)
        : Promise.resolve({ anterior: [], retrasada: [] }),
      idsParaDetalhar.length > 0
        ? db
            .from("sorteio_alocacoes")
            .select("sorteio_id, inscricao_id, time, papel")
            .in("sorteio_id", idsParaDetalhar)
        : Promise.resolve({ data: [] }),
      db
        .from("partidas")
        .select("id")
        .eq("jogo_id", jogoId)
        .limit(1)
        .maybeSingle(),
    ]);
  const partidaIniciada =
    Boolean(partidaRes.data) ||
    Boolean(jogo.partidas_encerradas_em) ||
    jogo.status === "encerrado";

  const configSorteio = extrairConfigSorteio(grupo?.config);
  const mapaTitular = new Map(titulares.map((t) => [t.inscricaoId, t]));
  const alocPorSorteio = new Map<
    string,
    Array<{ inscricao_id: string; time: string; papel: string }>
  >();

  for (const row of (alocRes.data ?? []) as Array<{
    sorteio_id: string;
    inscricao_id: string;
    time: string;
    papel: string;
  }>) {
    const lista = alocPorSorteio.get(row.sorteio_id);
    if (lista) {
      lista.push(row);
    } else {
      alocPorSorteio.set(row.sorteio_id, [row]);
    }
  }

  const mapaSorteiosPorId = new Map(listaSorteios.map((s) => [s.id, s]));
  const detalhesPorSorteio: Record<
    string,
    Omit<ReturnType<typeof avaliarSorteioEmMemoria>, "titulares">
  > = {};

  for (const idSort of idsParaDetalhar) {
    const s = mapaSorteiosPorId.get(idSort);
    if (!s) continue;
    const av = avaliarSorteioEmMemoria({
      sorteio: {
        id: s.id,
        jogo_id: jogoId,
        grupo_id: jogo.grupo_id,
        versao: s.versao,
        tipo: s.tipo as "automatico" | "manual",
        status: s.status,
        permitir_incompleto: Boolean(s.permitir_incompleto),
        goleiros_fixos: Boolean(s.goleiros_fixos),
        justificativa_repeticao: (s.justificativa_repeticao as string | null) ?? null,
        confirmado_em: (s.confirmado_em as string | null) ?? null,
      },
      titulares,
      mapaTitular,
      alocRows: alocPorSorteio.get(idSort) ?? [],
      refs,
      configSorteio,
    });
    detalhesPorSorteio[idSort] = sanitizarAvaliacaoPorPermissao(
      {
        sorteio: av.sorteio,
        alocacoes: av.alocacoes,
        validacaoDura: av.validacaoDura,
        penalidades: av.penalidades,
        repeticao: av.repeticao,
      },
      podeVerEstrelas,
    );
  }

  const avaliacao =
    podeGestao && sorteioAlvo ? (detalhesPorSorteio[sorteioAlvo.id] ?? null) : null;
  const podeVerListaParticipantes = podeGestao || podeEstrelasConvidado;
  const mostrarEstrelasParticipantes = podeVerEstrelas || podeEstrelasConvidado;
  const titularesLista = !podeVerListaParticipantes
    ? []
    : mostrarEstrelasParticipantes
      ? titulares
      : titulares.map((t) => ({ ...t, estrelas: null }));
  const suplentesConvidadosLista = !podeVerListaParticipantes
    ? []
    : mostrarEstrelasParticipantes
      ? suplentesConvidados
      : suplentesConvidados.map((s) => ({ ...s, estrelas: null }));
  const titularesIrregulares = titularesLista.filter(
    (t) => !ehStatusPagamentoRegular(t.status_pagamento),
  ).length;
  const cfgObjGrupo =
    grupo?.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? (grupo.config as {
          mp_pix_ativo?: boolean;
          formas_pagamento_aceitas?: string[];
        })
      : {};
  const aceitaPix =
    Boolean(cfgObjGrupo.mp_pix_ativo) ||
    (cfgObjGrupo.formas_pagamento_aceitas ?? ["pix"]).includes("pix");
  const estadoHorario = podeIniciarSorteioAutomatico({
    agora,
    aceitaPix,
    dataHoraPrazoPagamento: rodadaJogo.dataHoraPrazoPagamento,
    dataHoraSorteio: rodadaJogo.dataHoraSorteio,
    titularesAtivos: titularesLista.length,
    vagasTitulares: limites.vagasTitulares,
    titularesIrregulares,
    suplentesElegiveis,
  });
  const sorteioAutomaticoLiberado =
    auth.dados.usuario.is_superadmin || estadoHorario.liberado;

  const qtdAutomaticos = listaSorteios.filter(
    (s) => s.tipo === "automatico",
  ).length;

  const cota = calcularCotaSorteiosAutomaticos(
    qtdAutomaticos,
    Boolean(jogo.sorteios_auto_extras_liberados),
  );

  return jsonOk({
    grupo: grupoPayload,
    jogo: jogoPayload,
    nomesTimes,
    limites,
    sorteioAutomaticoLiberado,
    sorteioAntecipadoLiberado: estadoHorario.antecipado,
    motivoBloqueioHorario: auth.dados.usuario.is_superadmin
      ? null
      : (estadoHorario.motivoBloqueio ?? null),
    horarioPrazoPagamento,
    horarioSorteioAutomatico,
    dataHoraSorteioAutomatico,
    qtdAutomaticos: cota.qtdAutomaticos,
    sorteiosAutoExtrasLiberados: cota.extrasLiberados,
    limiteAutomaticos: cota.limiteAtual,
    permissoes: {
      podeGestao,
      podeLiberarIncompleto,
      podeGerarSorteio,
      podeConfirmarOuExtras,
      podeVerEstrelas,
      podeEstrelasConvidado,
      podeEditarColetes,
      podeExcluirColetes,
      visibilidadeTela: {
        adm: admVerTela,
        fiscal: fiscalVerTela,
      },
    },
    partidaIniciada,
    titulares: titularesLista,
    suplentesConvidados: suplentesConvidadosLista,
    sugestaoGoleirosFixos: avaliarSugestaoGoleirosFixos(
      titulares,
      configSorteio,
    ),
    sorteios: podeGestao ? listaSorteiosVisiveis : [],
    detalhesPorSorteio: podeGestao ? detalhesPorSorteio : {},
    sorteio: avaliacao?.sorteio ?? null,
    alocacoes: avaliacao?.alocacoes ?? [],
    validacaoDura: avaliacao?.validacaoDura ?? null,
    penalidades: avaliacao?.penalidades ?? null,
    repeticao: avaliacao?.repeticao ?? null,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
