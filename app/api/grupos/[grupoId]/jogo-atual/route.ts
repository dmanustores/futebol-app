import { connection } from "next/server";
import {
  avaliarFechamentoAutomaticoLista,
  calcularRodadaAtual,
} from "@/src/domain/cronograma";
import {
  resolverStatusFinanceiroDesistente,
  selecionarDesistentesLista,
} from "@/src/domain/desistencias";
import {
  ordenarFilaSuplentes,
  podeJogadorCancelar,
} from "@/src/domain/inscricao";
import {
  avaliarElegibilidadeMensalista,
  type StatusMensalidadeMembro,
  type TipoCobrancaMembro,
} from "@/src/domain/mensalidades";
import { podeTrocarFormaPagamento } from "@/src/domain/pagamento";
import {
  resolverPermissoesGrupo,
  temPermissaoGestao,
  temVisibilidadeJogador,
} from "@/src/domain/permissoes";
import { ehMesmoDiaNoFuso, obterPartesNoFuso } from "@/src/domain/tempo";
import {
  calcularLimitesListaGrupo,
  extrairConfigGrupo,
  resolverLocalEfetivoJogo,
} from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import {
  obterHorariosSaidaInscricoes,
  obterStatusFinanceiroDesistentes,
} from "@/src/server/desistencias";
import {
  construirContextoPermissaoGrupo as construirCtxPermissao,
  exigirPermissaoGrupo,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { executarTickGrupo } from "@/src/server/tick";

export async function GET(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  try {
    await connection();
  const { grupoId } = await context.params;
  const incluirLista =
    new URL(request.url).searchParams.get("incluirLista") === "1";

  const agora = new Date();
  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const tick = await executarTickGrupo(grupoId, agora);

  const grupo = tick.grupo;
  if (!grupo) return jsonErro("grupo_nao_encontrado", 404);

  const fuso = grupo.fuso || "America/Sao_Paulo";
  const rodada = calcularRodadaAtual(agora, grupo.config, fuso);
  const configGrupo = extrairConfigGrupo(grupo.config);
  const limites = calcularLimitesListaGrupo(configGrupo);
  const membro = auth.dados.membro;
  const cfgObj =
    grupo.config &&
    typeof grupo.config === "object" &&
    !Array.isArray(grupo.config)
      ? (grupo.config as Record<string, unknown>)
      : {};
  const permissoesGrupo = resolverPermissoesGrupo(cfgObj.permissoes);
  const ctxPerm = construirCtxPermissao(
    auth.dados.usuario,
    membro,
    permissoesGrupo,
  );
  const podeLiberar = temPermissaoGestao(ctxPerm, "lista.controle");
  const podePromover = podeLiberar;
  const podeGerenciarInscritos = temPermissaoGestao(ctxPerm, "lista.inscritos");
  const podeAprovarPix = temPermissaoGestao(ctxPerm, "fin.aprovar_pix");
  const podeCancelarJogoPerm = temPermissaoGestao(ctxPerm, "jogo.cancelar");
  const podeConfigurarConvidados =
    temPermissaoGestao(ctxPerm, "cfg.grupo") ||
    temPermissaoGestao(ctxPerm, "cfg.convidados");
  const podeVerSorteio = temPermissaoGestao(ctxPerm, "sorteio.gerenciar");
  const podeVerCodigoConvite = temPermissaoGestao(ctxPerm, "grupo.convidar");
  const podeVerPixValor = temVisibilidadeJogador(ctxPerm, "jog.pix_valor");
  const podeVerStatusPgtoLista = temVisibilidadeJogador(
    ctxPerm,
    "jog.status_pgto_lista",
  );
  const podeCompartilharWpp = temVisibilidadeJogador(
    ctxPerm,
    "jog.compartilhar_wpp",
  );
  const podeVerHistorico = temVisibilidadeJogador(ctxPerm, "jog.historico");
  const podeAlterarLocalJogo =
    podeLiberar || temPermissaoGestao(ctxPerm, "cfg.grupo");

  const grupoPayload = {
    id: grupo.id,
    nome: grupo.nome,
    fuso,
    codigo_convite: podeVerCodigoConvite ? (grupo.codigo_convite ?? undefined) : undefined,
    chave_pix: incluirLista && !podeVerPixValor ? undefined : configGrupo.chave_pix,
    formas_pagamento_aceitas: configGrupo.formas_pagamento_aceitas,
    mp_pix_ativo: Boolean(configGrupo.mp_pix_ativo),
    mp_taxa_modo: configGrupo.mp_taxa_modo ?? "absorver",
    local_nome: configGrupo.local_nome,
    local_url: configGrupo.local_url,
    local_lat: configGrupo.local_lat,
    local_lng: configGrupo.local_lng,
    local_override_ativo: false,
    local_padrao_nome: configGrupo.local_nome,
    locais_salvos: podeAlterarLocalJogo
      ? (configGrupo.locais_salvos ?? [])
      : undefined,
    promover_suplente_antes_prazo:
      configGrupo.promover_suplente_antes_prazo ?? false,
    credito_cancelamento_ativo:
      configGrupo.credito_cancelamento_ativo ?? true,
    convidados_ativo: configGrupo.convidados_ativo ?? true,
    convidados_limite_total: configGrupo.convidados_limite_total ?? 5,
    convidados_limite_por_membro:
      configGrupo.convidados_limite_por_membro ?? null,
    plano: configGrupo.plano ?? "pro",
  };

  if (!tick.jogoId || !tick.jogo) {
    return jsonOk({
      grupo: grupoPayload,
      jogo: null,
      ...(incluirLista
        ? {
            lista: {
              titulares: [],
              suplentes: [],
              naoPagos: [],
              desistentes: [],
              permissoes: { podeRemoverAdm: false },
            },
          }
        : {}),
    });
  }

  const db = getDb();
  const jogo = tick.jogo;
  const podeRemoverAdm = podeGerenciarInscritos;

  const { data: jogoLocalRow } = await db
    .from("jogos")
    .select(
      "local_override_nome, local_override_url, local_override_lat, local_override_lng",
    )
    .eq("id", jogo.id)
    .maybeSingle();

  const localEfetivo = resolverLocalEfetivoJogo(configGrupo, jogoLocalRow);
  const grupoPayloadEfetivo = {
    ...grupoPayload,
    local_nome: localEfetivo.local_nome,
    local_url: localEfetivo.local_url,
    local_lat: localEfetivo.local_lat,
    local_lng: localEfetivo.local_lng,
    local_override_ativo: localEfetivo.ehOverride,
  };

  if (incluirLista) {
    const [inscricoesRes, creditosRes] = await Promise.all([
      db
        .from("inscricoes")
        .select(
          "id, membro_id, eh_convidado, convidado_nome, convidado_por_membro_id, credito_utilizado_id, tipo, ordem, posicao, situacao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, criado_em, membro:membros!inscricoes_membro_id_fkey(apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(apelido)",
        )
        .eq("jogo_id", jogo.id)
        .in("situacao", [
          "ativa",
          "removida_nao_pago",
          "cancelada",
          "removida_adm",
        ])
        .order("ordem", { ascending: true }),
      membro
        ? db
            .from("creditos_membros")
            .select("id, valor, motivo")
            .eq("grupo_id", grupoId)
            .eq("membro_id", membro.id)
            .eq("status", "disponivel")
            .order("criado_em", { ascending: true })
        : Promise.resolve({ data: [] as Array<{ id: string; valor: number; motivo: string }> }),
    ]);

    const { data: inscricoes, error: erroLista } = inscricoesRes;
    if (erroLista) return jsonErro("falha_banco", 500, undefined, erroLista);

    const creditosDisp = creditosRes.data ?? [];
    const meuCreditoDisponivel =
      creditosDisp.length > 0
        ? {
            quantidade: creditosDisp.length,
            valorTotal: creditosDisp.reduce(
              (acc, c) => acc + Number(c.valor),
              0,
            ),
            proximoValor: Number(creditosDisp[0].valor),
            motivo: creditosDisp[0].motivo,
          }
        : null;

    const todas = (inscricoes ?? []).map((item) => {
      const m = Array.isArray(item.membro) ? item.membro[0] : item.membro;
      const u = m?.usuarios
        ? Array.isArray(m.usuarios)
          ? m.usuarios[0]
          : m.usuarios
        : null;
      const convPor = Array.isArray(item.convidado_por)
        ? item.convidado_por[0]
        : item.convidado_por;
      const ehConvidado = Boolean(item.eh_convidado);
      const apelido = ehConvidado
        ? (item.convidado_nome ?? "Convidado")
        : (m?.apelido ?? "Jogador");
      return {
        id: item.id,
        membro_id: item.membro_id,
        eh_convidado: ehConvidado,
        convidado_por_membro_id: item.convidado_por_membro_id ?? null,
        convidado_por_apelido: convPor?.apelido ?? null,
        pago_com_credito: Boolean(item.credito_utilizado_id),
        tipo: item.tipo,
        ordem: item.ordem,
        posicao: item.posicao,
        situacao: item.situacao,
        forma_pagamento: item.forma_pagamento,
        status_pagamento: item.status_pagamento,
        prazo_pagamento: item.prazo_pagamento,
        promovido_em: item.promovido_em,
        com_advertencia: Boolean(item.com_advertencia),
        apelido,
        nome: ehConvidado ? apelido : (u?.nome ?? apelido),
      };
    });

    const titularesLista = todas
      .filter((i) => i.situacao === "ativa" && i.tipo === "titular")
      .map((item, idx) => ({ ...item, ordem: idx + 1 }));
    const suplentesLista = ordenarFilaSuplentes(
      todas.filter((i) => i.situacao === "ativa" && i.tipo === "suplente"),
    ).map((item, idx) => ({ ...item, ordem: idx + 1 }));
    const naoPagosLista = todas.filter(
      (i) => i.situacao === "removida_nao_pago",
    );
    const idsSaida = todas
      .filter((i) => i.situacao === "cancelada" || i.situacao === "removida_adm")
      .map((i) => i.id);
    const [horariosSaida, statusFinDesistentes] = await Promise.all([
      obterHorariosSaidaInscricoes(idsSaida),
      obterStatusFinanceiroDesistentes(idsSaida),
    ]);
    const desistentesLista = selecionarDesistentesLista(
      todas.map((i, idx) => ({
        ...i,
        criado_em: inscricoes?.[idx]?.criado_em ?? null,
      })),
      horariosSaida,
    ).map((d) => ({
      ...d,
      ...resolverStatusFinanceiroDesistente(d, statusFinDesistentes.get(d.id)),
    }));

    const ativasNormalizadas = [...titularesLista, ...suplentesLista];
    const minhaInscricao = membro
      ? (ativasNormalizadas.find(
          (i) => !i.eh_convidado && i.membro_id === membro.id,
        ) ?? null)
      : null;

    const sanitizarItem = <
      T extends {
        membro_id: string;
        eh_convidado: boolean;
        forma_pagamento: string | null;
        status_pagamento: string | null;
        prazo_pagamento: string | null;
      },
    >(
      item: T,
    ) => {
      const ehProprio =
        Boolean(membro?.id) &&
        !item.eh_convidado &&
        item.membro_id === membro?.id;
      if (podeVerStatusPgtoLista || ehProprio) return item;
      return {
        ...item,
        forma_pagamento: null,
        status_pagamento: null,
        prazo_pagamento: null,
        pix_estornado: false,
        credito_gerado: false,
        credito_status: null,
      };
    };

    const titularesListaSeguros = titularesLista.map(sanitizarItem);
    const suplentesListaSeguros = suplentesLista.map(sanitizarItem);
    const naoPagosListaSeguros = naoPagosLista.map(sanitizarItem);
    const desistentesListaSeguros = desistentesLista.map(sanitizarItem);

    const meusConvidadosAtivos = membro
      ? todas.filter(
          (i) =>
            i.situacao === "ativa" &&
            i.eh_convidado &&
            i.convidado_por_membro_id === membro.id,
        ).length
      : 0;

    const podeCancelar =
      Boolean(minhaInscricao) &&
      ["aberto", "fechado"].includes(jogo.status) &&
      podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento);

    const podeTrocarForma = Boolean(
      minhaInscricao &&
        podeTrocarFormaPagamento(
          {
            situacao: "ativa",
            tipo: minhaInscricao.tipo as "titular" | "suplente",
            status_pagamento: minhaInscricao.status_pagamento as
              | "pendente"
              | "pago"
              | "local"
              | "contestado"
              | "mensalista",
            prazo_pagamento: minhaInscricao.prazo_pagamento,
          },
          agora,
          rodada.dataHoraPrazoPagamento,
        ),
    );

    let minhaMensalidade: {
      tipo_cobranca: TipoCobrancaMembro;
      mensalidade_ativa: boolean;
      ano: number;
      mes: number;
      valor: number | null;
      dia_vencimento: number;
      status: StatusMensalidadeMembro;
      vencida: boolean;
      em_aberto_no_prazo: boolean;
    } | null = null;

    if (membro && configGrupo.mensalidade_ativa) {
      const tipoCobranca: TipoCobrancaMembro =
        membro.tipo_cobranca === "mensalista" ? "mensalista" : "avulso";
      const partesJogo = obterPartesNoFuso(new Date(jogo.data_hora), fuso);
      let statusMens: StatusMensalidadeMembro = "pendente";

      if (tipoCobranca === "mensalista") {
        const { data: mensRow } = await getDb()
          .from("mensalidades_membros")
          .select("status")
          .eq("grupo_id", grupoId)
          .eq("membro_id", membro.id)
          .eq("ano", partesJogo.ano)
          .eq("mes", partesJogo.mes)
          .maybeSingle();
        if (
          mensRow?.status === "pago" ||
          mensRow?.status === "isento" ||
          mensRow?.status === "pendente"
        ) {
          statusMens = mensRow.status;
        }
      }

      const eleg = avaliarElegibilidadeMensalista({
        mensalidadeAtiva: true,
        tipoCobranca,
        statusMensalidade: statusMens,
        diaVencimento: configGrupo.dia_vencimento_mensalidade,
        agora,
        dataJogo: new Date(jogo.data_hora),
        fuso,
      });

      minhaMensalidade = {
        tipo_cobranca: tipoCobranca,
        mensalidade_ativa: true,
        ano: eleg.ano,
        mes: eleg.mes,
        valor: configGrupo.valor_mensalidade ?? null,
        dia_vencimento: eleg.diaVencimento,
        status: statusMens,
        vencida: eleg.modo === "mensalidade_vencida",
        em_aberto_no_prazo: eleg.mensalidadeEmAbertoNoPrazo,
      };
    }

    let reabertaManualPosPrazo = false;
    if (
      podeLiberar &&
      jogo.status === "aberto" &&
      agora.getTime() >= rodada.dataHoraFechamentoLista.getTime()
    ) {
      const prazoFechamentoIso = rodada.dataHoraFechamentoLista.toISOString();
      const { data: reaberturaRow } = await db
        .from("logs")
        .select("criado_em")
        .eq("entidade", "jogos")
        .eq("entidade_id", jogo.id)
        .eq("acao", "lista_reaberta_manual")
        .gte("criado_em", prazoFechamentoIso)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle();

      reabertaManualPosPrazo = avaliarFechamentoAutomaticoLista({
        agora,
        statusJogo: jogo.status,
        dataHoraFechamentoLista: rodada.dataHoraFechamentoLista,
        ultimaReaberturaManualEm: reaberturaRow?.criado_em
          ? new Date(reaberturaRow.criado_em)
          : null,
      }).requerFechamentoManualPorReabertura;
    }

    return jsonOk({
      grupo: grupoPayloadEfetivo,
      jogo: {
        ...jogo,
        valor: podeVerPixValor ? Number(jogo.valor) : 0,
        abertura_prevista: rodada.dataHoraAbertura.toISOString(),
        prazo_pagamento_padrao: rodada.dataHoraPrazoPagamento.toISOString(),
        hora_sorteio_padrao: rodada.dataHoraSorteio.toISOString(),
        reaberta_manual_pos_prazo: reabertaManualPosPrazo,
        titulares: titularesLista.length,
        suplentes: suplentesLista.length,
        quantidade_times: limites.quantidadeTimes,
        vagas_titulares: limites.vagasTitulares,
        vagas_suplentes: limites.vagasSuplentes,
        vagas_totais: limites.vagasTotais,
      },
      membro: membro
        ? {
            id: membro.id,
            apelido: membro.apelido,
            posicao: membro.posicao,
            tipo_cobranca: membro.tipo_cobranca ?? "avulso",
          }
        : null,
      minhaInscricao: minhaInscricao
        ? {
            ...minhaInscricao,
            ordem: (() => {
              const listaOrdem =
                minhaInscricao.tipo === "titular"
                  ? titularesLista
                  : suplentesLista;
              const idx = listaOrdem.findIndex(
                (i) => i.id === minhaInscricao.id,
              );
              return idx >= 0 ? idx + 1 : minhaInscricao.ordem;
            })(),
          }
        : null,
      minhaMensalidade,
      meuCreditoDisponivel,
      ultimoPagamento: null,
      permissoes: {
        podeLiberar,
        podePromover,
        podeGerenciarInscritos,
        podeAprovarPix,
        podeVerSorteio,
        podeVerEmergenciaCancelar: podeCancelarJogoPerm,
        podeCancelarJogo:
          podeCancelarJogoPerm &&
          ["aberto", "fechado", "sorteado"].includes(jogo.status) &&
          ehMesmoDiaNoFuso(agora, new Date(jogo.data_hora), fuso) &&
          titularesLista.length + suplentesLista.length > 0,
        podeReabrirJogo: auth.dados.usuario.is_superadmin,
        podeInscrever:
          auth.dados.usuario.is_superadmin ||
          Boolean(membro && membro.status === "ativo"),
        podeCancelar,
        podeTrocarForma,
        podeConfigurarConvidados,
        podeVerPixValor,
        podeVerStatusPgtoLista,
        podeCompartilharWpp,
        podeVerHistorico,
        podeAlterarLocalJogo,
      },
      convidadosInfo: {
        ativo: configGrupo.convidados_ativo ?? true,
        limiteTotal: configGrupo.convidados_limite_total ?? 5,
        limitePorMembro: configGrupo.convidados_limite_por_membro ?? null,
        meusConvidadosNoJogo: meusConvidadosAtivos,
        podeCancelarConvidado:
          ["aberto", "fechado"].includes(jogo.status) &&
          podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento),
      },
      lista: {
        titulares: titularesListaSeguros,
        suplentes: suplentesListaSeguros,
        naoPagos: naoPagosListaSeguros,
        desistentes: desistentesListaSeguros,
        permissoes: {
          podeRemoverAdm,
          podeAprovarPix,
        },
      },
    });
  }

  const { data: inscricoesAtivas } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, tipo, ordem, posicao, forma_pagamento, status_pagamento, prazo_pagamento, promovido_em, com_advertencia, eh_convidado, convidado_nome, convidado_por_membro_id, credito_utilizado_id, criado_em, membro:membros!inscricoes_membro_id_fkey(apelido), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(apelido)",
    )
    .eq("jogo_id", jogo.id)
    .eq("situacao", "ativa")
    .order("ordem", { ascending: true });

  const lista = inscricoesAtivas ?? [];
  const titularesRows = lista.filter((i) => i.tipo === "titular");
  const titulares = titularesRows.length;
  const suplentes = lista.filter((i) => i.tipo === "suplente").length;

  const titularesResumo = titularesRows.map((i) => {
    const m = Array.isArray(i.membro) ? i.membro[0] : i.membro;
    const convPor = Array.isArray(i.convidado_por)
      ? i.convidado_por[0]
      : i.convidado_por;
    const ehProprio =
      Boolean(membro?.id) && !i.eh_convidado && i.membro_id === membro?.id;
    return {
      id: i.id,
      apelido: i.eh_convidado
        ? (i.convidado_nome ?? "Convidado")
        : (m?.apelido ?? "Jogador"),
      forma_pagamento:
        podeVerStatusPgtoLista || ehProprio
          ? (i.forma_pagamento as "pix" | "dinheiro" | "cartao")
          : null,
      status_pagamento:
        podeVerStatusPgtoLista || ehProprio
          ? (i.status_pagamento as
              | "pendente"
              | "pago"
              | "local"
              | "contestado")
          : null,
      eh_convidado: Boolean(i.eh_convidado),
      convidado_por_membro_id: i.convidado_por_membro_id ?? null,
      convidado_por_apelido: convPor?.apelido ?? null,
    };
  });

  const minhaInscricaoRow = membro
    ? (lista.find((i) => !i.eh_convidado && i.membro_id === membro.id) ?? null)
    : null;

  const minhaInscricao = minhaInscricaoRow
    ? {
        ...minhaInscricaoRow,
        pago_com_credito: Boolean(minhaInscricaoRow.credito_utilizado_id),
      }
    : null;

  const podeCancelar =
    Boolean(minhaInscricao) &&
    ["aberto", "fechado"].includes(jogo.status) &&
    podeJogadorCancelar(agora, rodada.dataHoraPrazoPagamento);

  const podeTrocarForma = Boolean(
    minhaInscricao &&
      podeTrocarFormaPagamento(
        {
          situacao: "ativa",
          tipo: minhaInscricao.tipo as "titular" | "suplente",
          status_pagamento: minhaInscricao.status_pagamento as
            | "pendente"
            | "pago"
            | "local"
            | "contestado",
          prazo_pagamento: minhaInscricao.prazo_pagamento,
        },
        agora,
        rodada.dataHoraPrazoPagamento,
      ),
  );

  let ultimoPagamento: {
    id: string;
    valor: number;
    codigo_transacao: string;
    data_hora_pix: string;
    contestado: boolean;
    motivo_contestacao: string | null;
    estornado: boolean;
    origem?: "manual" | "mercadopago";
    valor_bruto_mp?: number | null;
    taxa_mp?: number;
    valor_liquido_mp?: number | null;
  } | null = null;

  let creditoUtilizado: {
    id: string;
    valor: number;
    motivo: string;
    criado_em: string;
    utilizado_em: string | null;
    pago_em: string | null;
    origem_jogo_data_hora: string | null;
  } | null = null;

  if (minhaInscricao) {
    const [pagRes, creditoRes] = await Promise.all([
      db
        .from("pagamentos")
        .select(
          "id, valor, codigo_transacao, data_hora_pix, contestado, motivo_contestacao, estornado, origem, valor_bruto_mp, taxa_mp, valor_liquido_mp",
        )
        .eq("inscricao_id", minhaInscricao.id)
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle(),
      minhaInscricao.credito_utilizado_id
        ? db
            .from("creditos_membros")
            .select(
              "id, valor, motivo, criado_em, utilizado_em, origem_jogo_id, origem_inscricao_id, origem_jogo:jogos!creditos_membros_origem_jogo_id_fkey(data_hora)",
            )
            .eq("id", minhaInscricao.credito_utilizado_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (pagRes.data) {
      ultimoPagamento = {
        ...pagRes.data,
        valor: Number(pagRes.data.valor),
        origem:
          pagRes.data.origem === "mercadopago" ? "mercadopago" : "manual",
        valor_bruto_mp:
          pagRes.data.valor_bruto_mp !== null &&
          pagRes.data.valor_bruto_mp !== undefined
            ? Number(pagRes.data.valor_bruto_mp)
            : null,
        taxa_mp: Number(pagRes.data.taxa_mp ?? 0),
        valor_liquido_mp:
          pagRes.data.valor_liquido_mp !== null &&
          pagRes.data.valor_liquido_mp !== undefined
            ? Number(pagRes.data.valor_liquido_mp)
            : null,
      };
    }

    const cred = creditoRes.data;
    if (cred) {
      let pagoEm: string | null = null;
      if (cred.origem_inscricao_id) {
        const { data: pagOrigem } = await db
          .from("pagamentos")
          .select("data_hora_pix, criado_em")
          .eq("inscricao_id", cred.origem_inscricao_id)
          .order("criado_em", { ascending: false })
          .limit(1)
          .maybeSingle();
        pagoEm = pagOrigem?.data_hora_pix ?? pagOrigem?.criado_em ?? null;
      }

      const origemJogo = Array.isArray(cred.origem_jogo)
        ? cred.origem_jogo[0]
        : cred.origem_jogo;

      creditoUtilizado = {
        id: cred.id,
        valor: Number(cred.valor),
        motivo: cred.motivo,
        criado_em: cred.criado_em,
        utilizado_em: cred.utilizado_em ?? minhaInscricao.criado_em ?? null,
        pago_em: pagoEm,
        origem_jogo_data_hora: origemJogo?.data_hora ?? null,
      };
    }
  }

  return jsonOk({
    grupo: grupoPayloadEfetivo,
    jogo: {
      ...jogo,
      valor: Number(jogo.valor),
      abertura_prevista: rodada.dataHoraAbertura.toISOString(),
      prazo_pagamento_padrao: rodada.dataHoraPrazoPagamento.toISOString(),
      hora_sorteio_padrao: rodada.dataHoraSorteio.toISOString(),
      titulares,
      suplentes,
      quantidade_times: limites.quantidadeTimes,
      vagas_titulares: limites.vagasTitulares,
      vagas_suplentes: limites.vagasSuplentes,
      vagas_totais: limites.vagasTotais,
    },
    membro: membro
      ? {
          id: membro.id,
          apelido: membro.apelido,
          posicao: membro.posicao,
        }
      : null,
    minhaInscricao: minhaInscricao
      ? {
          ...minhaInscricao,
          ordem: (() => {
            const listaOrdem =
              minhaInscricao.tipo === "titular"
                ? titularesRows
                : ordenarFilaSuplentes(
                    lista.filter((i) => i.tipo === "suplente"),
                  );
            const idx = listaOrdem.findIndex((i) => i.id === minhaInscricao.id);
            return idx >= 0 ? idx + 1 : minhaInscricao.ordem;
          })(),
        }
      : null,
    ultimoPagamento,
    creditoUtilizado,
    permissoes: {
      podeLiberar,
      podePromover,
      podeGerenciarInscritos,
      podeAprovarPix,
      podeVerSorteio,
      podeVerEmergenciaCancelar: podeCancelarJogoPerm,
      podeCancelarJogo:
        podeCancelarJogoPerm &&
        ["aberto", "fechado", "sorteado"].includes(jogo.status) &&
        ehMesmoDiaNoFuso(agora, new Date(jogo.data_hora), fuso) &&
        titulares + suplentes > 0,
      podeReabrirJogo: auth.dados.usuario.is_superadmin,
      podeInscrever: Boolean(membro && membro.status === "ativo"),
      podeCancelar,
      podeTrocarForma,
      podeVerPixValor,
      podeVerStatusPgtoLista,
      podeCompartilharWpp,
      podeVerHistorico,
      podeAlterarLocalJogo,
    },
    lista: {
      titulares: titularesResumo,
    },
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
