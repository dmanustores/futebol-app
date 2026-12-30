import { connection, NextResponse } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { extrairCoresColetes } from "@/src/domain/coletes";
import { fetchLinkMapaSeguro } from "@/src/lib/mapa-url";
import {
  planoPermiteBotWhatsapp,
  planoPermiteEditarMensagensBot,
} from "@/src/domain/mensagens-catalogo";
import {
  atualizarGrupoConfigSchema,
  extrairConfigGrupo,
} from "@/src/schemas/grupos";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { verificarNomeGrupoDisponivel } from "@/src/server/grupos-nome";
import {
  exigirPermissaoGrupo,
  jsonErro,
  jsonOk,
  obterPermissoesDoGrupo,
  verificarPermissaoAcaoMembro,
} from "@/src/server/guards";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaPlanoRestrito,
} from "@/src/server/planos";
import { verificarERecalcularListaGrupo } from "@/src/server/recalcular-lista";
import { botWhatsappEstaConfigurado } from "@/src/server/whatsapp-bot";

function extrairCoordsDeUrl(urlStr: string): { lat: number; lng: number } | null {
  const padroes = [
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&](?:q|query|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
  ];
  for (const regex of padroes) {
    const match = urlStr.match(regex);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        return { lat, lng };
      }
    }
  }
  return null;
}

async function resolverCoordsDeLinkMapa(
  rawUrl: string,
): Promise<{ lat: number; lng: number } | null> {
  const diretas = extrairCoordsDeUrl(rawUrl);
  if (diretas) return diretas;
  try {
    const resolvido = await fetchLinkMapaSeguro(
      rawUrl,
      {
        "User-Agent": "FutebolApp/1.0 (https://www.peneira-fc.app.br)",
      },
      { lerHtml: true, timeoutMs: 5000 },
    );
    if (!resolvido) return null;
    const daUrl = extrairCoordsDeUrl(resolvido.finalUrl);
    if (daUrl) return daUrl;
    return resolvido.html ? extrairCoordsDeUrl(resolvido.html) : null;
  } catch {
    return null;
  }
}

/** GET /api/grupos/[grupoId]/config: dados e configurações do grupo. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  try {
    await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoGrupo(grupoId, "membro");
  if (!auth.ok) return auth.resposta;

  const { usuario, membro } = auth.dados;
  const permissoesGrupo = await obterPermissoesDoGrupo(grupoId);
  const ctxPerm = {
    isSuperadmin: usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(usuario),
    papelAdm: Boolean(membro?.papel_adm),
    papelFiscal: Boolean(membro?.papel_fiscal),
    permissoes: permissoesGrupo,
  };
  const podeGrupo = temPermissaoGestao(ctxPerm, "cfg.grupo");
  const podeEditarDados = podeGrupo;
  const podeEditarLista = podeGrupo;
  const podeEditarPartida = podeGrupo;
  const podeEditarBot = temPermissaoGestao(ctxPerm, "cfg.bot");
  const podeEditar =
    podeEditarDados || podeEditarLista || podeEditarPartida || podeEditarBot;
  const podeConfigurarConvidados =
    podeEditarLista || temPermissaoGestao(ctxPerm, "cfg.convidados");
  const podeGerenciarColetes = temPermissaoGestao(ctxPerm, "col.gerenciar");
  const podeExcluirColetes = podeGerenciarColetes;
  const podeRenovarConvite = podeGrupo;

  const db = getDb();
  const [grupoRes, partidaAtivaRes] = await Promise.all([
    db
      .from("grupos")
      .select("id, nome, codigo_convite, fuso, config, criado_em")
      .eq("id", grupoId)
      .maybeSingle(),
    db
      .from("partidas")
      .select("id, jogos!inner(grupo_id, partidas_encerradas_em)")
      .eq("jogos.grupo_id", grupoId)
      .is("jogos.partidas_encerradas_em", null)
      .in("status", ["em_andamento", "pausada"])
      .limit(1)
      .maybeSingle(),
  ]);

  const { data: grupo, error } = grupoRes;
  if (error) return jsonErro("falha_banco", 500);
  if (!grupo) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  return jsonOk({
    grupo: {
      id: grupo.id,
      nome: grupo.nome,
      fuso: grupo.fuso,
      criado_em: grupo.criado_em,
      codigo_convite: podeEditarDados || podeRenovarConvite ? grupo.codigo_convite : undefined,
      config: extrairConfigGrupo(grupo.config),
    },
    partidaEmAndamento: Boolean(partidaAtivaRes.data),
    coletes: extrairCoresColetes(grupo.config),
    whatsappBot: {
      servidorConfigurado: botWhatsappEstaConfigurado(),
    },
    permissoes: {
      isSuperadmin: ctxPerm.isSuperadmin && !ctxPerm.modoJogadorSimulado,
      podeEditar,
      podeEditarDados,
      podeEditarLista,
      podeEditarPartida,
      podeEditarBot,
      podeGerenciarColetes,
      podeExcluirColetes,
      podeConfigurarConvidados,
      podeRenovarConvite,
    },
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}

/** PATCH /api/grupos/[grupoId]/config: atualiza nome e dados do grupo (ADM ou superadmin). */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  try {
  const { grupoId } = await context.params;
  const auth = await exigirPermissaoGrupo(grupoId, "fiscal");
  if (!auth.ok) return auth.resposta;

  const permissoesGrupo = await obterPermissoesDoGrupo(grupoId);
  const { usuario, membro } = auth.dados;

  const checarSecao = (chave: "cfg.grupo" | "cfg.bot") =>
    verificarPermissaoAcaoMembro(usuario, membro, permissoesGrupo, chave).ok;

  const podeGrupo = checarSecao("cfg.grupo");
  const podeDados = podeGrupo;
  const podeLista = podeGrupo;
  const podePartida = podeGrupo;
  const podeBot = checarSecao("cfg.bot");

  if (!podeDados && !podeLista && !podePartida && !podeBot) {
    return jsonErro("sem_permissao", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = atualizarGrupoConfigSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: atual, error: erroBusca } = await db
    .from("grupos")
    .select("id, nome, codigo_convite, fuso, config")
    .eq("id", grupoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!atual) return jsonErro("Grupo não encontrado.", 404, "nao_encontrado");

  const configAntes = extrairConfigGrupo(atual.config);
  const ctxPlano = await obterContextoPlanoGrupo(grupoId);
  const planoAtual = configAntes.plano ?? "pro";
  const permiteBot = ctxPlano
    ? ctxPlano.permissoes.permiteBotWhatsapp
    : planoPermiteBotWhatsapp(planoAtual);
  const permiteEditarFrases = ctxPlano
    ? ctxPlano.permissoes.permiteEditarMensagensBot
    : planoPermiteEditarMensagensBot(planoAtual);

  const configAtualBruta =
    atual.config &&
    typeof atual.config === "object" &&
    !Array.isArray(atual.config)
      ? (atual.config as Record<string, unknown>)
      : {};

  const {
    nome,
    chave_pix,
    formas_pagamento_aceitas,
    dia_jogo,
    hora_jogo,
    hora_fim_jogo,
    dias_abertura_lista,
    hora_prazo_pagamento,
    hora_fechamento_lista,
    hora_sorteio,
    local_nome,
    local_url,
    local_lat,
    local_lng,
    locais_salvos,
    tempo_partida_minutos,
    limite_gols,
    retencao_logs_dias,
    regra_empate,
    ordem_inicio_partidas,
    quantidade_times,
    jogadores_linha_por_time,
    vagas_suplentes,
    confirmar_zerar_sorteio,
    acao_horario_jogo,
    promover_suplente_antes_prazo,
    credito_cancelamento_ativo,
    mensalidade_ativa,
    valor_mensalidade,
    dia_vencimento_mensalidade,
    mp_pix_ativo,
    mp_cartao_ativo,
    mp_taxa_modo,
    convidados_ativo,
    convidados_limite_total,
    convidados_limite_por_membro,
    whatsapp_bot_ativo,
    whatsapp_comandos_ativos,
    whatsapp_grupo_jid,
    whatsapp_mensagens,
    whatsapp_mensagens_variantes,
    whatsapp_comandos_variantes,
    whatsapp_eventos,
    whatsapp_lembrete_config,
  } = parsed.data;

  if (podeBot && !permiteBot && whatsapp_bot_ativo) {
    return respostaPlanoRestrito(
      "O Bot de WhatsApp está disponível no plano PRO.",
      "plano_sem_bot",
    );
  }

  if (ctxPlano) {
    if (podeLista && quantidade_times > ctxPlano.permissoes.maxTimes) {
      return respostaPlanoRestrito(
        `No plano Basic o limite é de até ${ctxPlano.permissoes.maxTimes} times por rodada. Faça upgrade para o PRO para usar 4 times.`,
      );
    }

    if (podeLista && !ctxPlano.permissoes.podeAlterarLimiteConvidados) {
      const limiteAtual = configAntes.convidados_limite_total ?? 5;
      if (
        convidados_limite_total !== limiteAtual &&
        (convidados_limite_total === null ||
          convidados_limite_total >
            (ctxPlano.permissoes.maxConvidadosPorJogo ?? 5))
      ) {
        return respostaPlanoRestrito(
          `No plano Basic o limite de convidados é fixo em até ${ctxPlano.permissoes.maxConvidadosPorJogo ?? 5} por jogo.`,
        );
      }
    }

    if (podeDados && !ctxPlano.permissoes.permiteMensalistas && mensalidade_ativa) {
      return respostaPlanoRestrito(
        "Mensalistas estão disponíveis no plano PRO.",
      );
    }

    if (
      podeDados &&
      !ctxPlano.permissoes.permiteMercadoPago &&
      (mp_pix_ativo || mp_cartao_ativo)
    ) {
      return respostaPlanoRestrito(
        "Pix Automático (Mercado Pago) está disponível no plano PRO.",
      );
    }
  }

  let latFinal = podeDados ? local_lat : configAntes.local_lat;
  let lngFinal = podeDados ? local_lng : configAntes.local_lng;
  if (podeDados && local_url && (latFinal === null || lngFinal === null)) {
    const resolvidas = await resolverCoordsDeLinkMapa(local_url);
    if (resolvidas) {
      latFinal = resolvidas.lat;
      lngFinal = resolvidas.lng;
    }
  }

  const nomeEfetivo = podeDados ? nome : atual.nome;
  if (podeDados) {
    try {
      const { disponivel, nomeExistente } = await verificarNomeGrupoDisponivel(
        nomeEfetivo,
        grupoId,
      );
      if (!disponivel) {
        return jsonErro(
          `Já existe um grupo com o nome "${nomeExistente ?? nomeEfetivo}". Escolha um nome diferente.`,
          409,
          "nome_grupo_duplicado",
        );
      }
    } catch {
      return jsonErro("falha_banco", 500);
    }
  }
  const diaJogoEfetivo = podeDados
    ? typeof dia_jogo === "number"
      ? dia_jogo
      : 1
    : typeof configAntes.dia_jogo === "number"
      ? configAntes.dia_jogo
      : 1;
  const diasAberturaEfetivo = podeLista
    ? dias_abertura_lista
    : (configAntes.dias_abertura_lista ?? 3);
  const diaAberturaSincronizado =
    (((diaJogoEfetivo - diasAberturaEfetivo) % 7) + 7) % 7;

  const quantidadeTimesEfetivo = podeLista
    ? quantidade_times
    : (configAntes.quantidade_times ?? 3);
  const jogadoresLinhaEfetivo = podeLista
    ? jogadores_linha_por_time
    : (configAntes.jogadores_linha_por_time ?? 4);
  const vagasSuplentesEfetivo = podeLista
    ? vagas_suplentes
    : (configAntes.vagas_suplentes ?? 5);

  const regraEmpateBruta = podePartida
    ? regra_empate
    : (configAntes.regra_empate ?? "sai_quem_estava_ganhando");
  const regraEmpateNormalizada =
    regraEmpateBruta === "saem_os_dois" && quantidadeTimesEfetivo < 4
      ? "sai_quem_estava_ganhando"
      : regraEmpateBruta;

  const novaConfigBruta: Record<string, unknown> = {
    ...configAtualBruta,
    ...(podeDados
      ? {
          chave_pix,
          formas_pagamento_aceitas,
          dia_jogo,
          hora_jogo,
          hora_fim_jogo,
          hora_prazo_pagamento,
          local_nome,
          local_url,
          local_lat: latFinal,
          local_lng: lngFinal,
          locais_salvos: locais_salvos ?? configAntes.locais_salvos ?? [],
          retencao_logs_dias,
          mensalidade_ativa,
          valor_mensalidade,
          dia_vencimento_mensalidade,
          mp_pix_ativo,
          mp_cartao_ativo,
          mp_taxa_modo,
        }
      : {}),
    ...(podeLista
      ? {
          dias_abertura_lista,
          dia_abertura: diaAberturaSincronizado,
          hora_fechamento_lista,
          hora_sorteio,
          quantidade_times: quantidadeTimesEfetivo,
          jogadores_linha_por_time: jogadoresLinhaEfetivo,
          vagas_suplentes: vagasSuplentesEfetivo,
          promover_suplente_antes_prazo,
          credito_cancelamento_ativo,
          convidados_ativo,
          convidados_limite_total,
          convidados_limite_por_membro,
        }
      : podeDados
        ? { dia_abertura: diaAberturaSincronizado }
        : {}),
    ...(podePartida
      ? {
          tempo_partida_minutos,
          limite_gols,
          regra_empate: regraEmpateNormalizada,
          ordem_inicio_partidas,
        }
      : {}),
    ...(podeBot
      ? {
          whatsapp_bot_ativo: permiteBot ? whatsapp_bot_ativo : false,
          whatsapp_comandos_ativos,
          whatsapp_grupo_jid,
          ...(whatsapp_mensagens !== undefined ? { whatsapp_mensagens } : {}),
          ...(permiteEditarFrases && whatsapp_mensagens_variantes !== undefined
            ? { whatsapp_mensagens_variantes }
            : {}),
          ...(permiteEditarFrases && whatsapp_comandos_variantes !== undefined
            ? { whatsapp_comandos_variantes }
            : {}),
          ...(whatsapp_eventos !== undefined ? { whatsapp_eventos } : {}),
          ...(whatsapp_lembrete_config !== undefined
            ? { whatsapp_lembrete_config }
            : {}),
        }
      : {}),
  };

  const alterouEstruturaTimes =
    podeLista &&
    ((configAntes.quantidade_times ?? 3) !== quantidadeTimesEfetivo ||
      (configAntes.jogadores_linha_por_time ?? 4) !== jogadoresLinhaEfetivo);
  const alterouSuplentes =
    podeLista && (configAntes.vagas_suplentes ?? 5) !== vagasSuplentesEfetivo;

  if (alterouEstruturaTimes || alterouSuplentes) {
    const recalculo = await verificarERecalcularListaGrupo({
      grupoId,
      novaConfig: novaConfigBruta,
      alterouEstruturaTimes,
      confirmarZerarSorteio: Boolean(confirmar_zerar_sorteio),
    });

    if (!recalculo.ok) {
      return NextResponse.json(
        {
          error: recalculo.erro,
          codigo: recalculo.codigo,
          qtdSorteios: recalculo.qtdSorteios,
        },
        { status: recalculo.status },
      );
    }
  }

  const fuso = atual.fuso || "America/Sao_Paulo";
  const agoraCron = new Date();
  const rodadaAntes = calcularRodadaAtual(agoraCron, configAntes, fuso);
  const rodadaDepois = calcularRodadaAtual(agoraCron, novaConfigBruta, fuso);
  const antigaDataHoraIso = rodadaAntes.dataHoraJogo.toISOString();
  const novaDataHoraIso = rodadaDepois.dataHoraJogo.toISOString();
  const mudouDataHoraJogo =
    podeDados && antigaDataHoraIso !== novaDataHoraIso;

  let jogoParaMigrarHorario: { id: string; status: string } | null = null;
  if (mudouDataHoraJogo) {
    const { data: jogoAnterior } = await db
      .from("jogos")
      .select("id, status")
      .eq("grupo_id", grupoId)
      .eq("data_hora", antigaDataHoraIso)
      .in("status", ["agendado", "aberto", "fechado", "sorteado"])
      .maybeSingle();

    const candidatoJogo =
      jogoAnterior ??
      (
        await db
          .from("jogos")
          .select("id, status")
          .eq("grupo_id", grupoId)
          .in("status", ["aberto", "fechado", "sorteado"])
          .order("data_hora", { ascending: false })
          .limit(1)
          .maybeSingle()
      ).data;

    if (candidatoJogo) {
      const { count: qtdInscritos } = await db
        .from("inscricoes")
        .select("id", { count: "exact", head: true })
        .eq("jogo_id", candidatoJogo.id)
        .eq("situacao", "ativa");

      if ((qtdInscritos ?? 0) > 0) {
        if (!acao_horario_jogo) {
          return NextResponse.json(
            {
              error: `Existem ${qtdInscritos} jogador(es) cadastrado(s) na lista atual. Deseja manter os jogadores cadastrados no novo horário?`,
              codigo: "requer_confirmacao_horario_jogo",
              qtdInscritos,
            },
            { status: 409 },
          );
        }
        if (acao_horario_jogo === "manter") {
          jogoParaMigrarHorario = candidatoJogo;
        }
      }
    }
  }

  const { data: atualizado, error: erroUpdate } = await db
    .from("grupos")
    .update({
      nome: nomeEfetivo,
      config: novaConfigBruta,
    })
    .eq("id", grupoId)
    .select("id, nome, codigo_convite, fuso, config, criado_em")
    .single();

  if (erroUpdate || !atualizado) {
    return jsonErro(
      "Não foi possível salvar os dados do grupo.",
      500,
      "falha_banco",
    );
  }

  if (jogoParaMigrarHorario) {
    const { data: colisaoNovaData } = await db
      .from("jogos")
      .select("id, status")
      .eq("grupo_id", grupoId)
      .eq("data_hora", novaDataHoraIso)
      .neq("id", jogoParaMigrarHorario.id)
      .maybeSingle();

    if (colisaoNovaData) {
      const [{ count: qtdColisao }, { count: qtdSorteiosCol }, { count: qtdPartidasCol }] =
        await Promise.all([
          db
            .from("inscricoes")
            .select("id", { count: "exact", head: true })
            .eq("jogo_id", colisaoNovaData.id)
            .eq("situacao", "ativa"),
          db
            .from("sorteios")
            .select("id", { count: "exact", head: true })
            .eq("jogo_id", colisaoNovaData.id),
          db
            .from("partidas")
            .select("id", { count: "exact", head: true })
            .eq("jogo_id", colisaoNovaData.id),
        ]);

      if (
        (qtdColisao ?? 0) === 0 &&
        (qtdSorteiosCol ?? 0) === 0 &&
        (qtdPartidasCol ?? 0) === 0 &&
        (colisaoNovaData.status === "agendado" ||
          colisaoNovaData.status === "aberto")
      ) {
        await db.from("jogos").delete().eq("id", colisaoNovaData.id);
      }
    }

    const { error: erroMigrarJogo } = await db
      .from("jogos")
      .update({
        data_hora: novaDataHoraIso,
        valor: rodadaDepois.valor,
      })
      .eq("id", jogoParaMigrarHorario.id);

    if (erroMigrarJogo) {
      return jsonErro(
        "Configuração salva, mas já existe outra lista criada para esse horário.",
        409,
        "conflito_jogo_horario",
      );
    }

    await db
      .from("inscricoes")
      .update({
        prazo_pagamento: rodadaDepois.dataHoraPrazoPagamento.toISOString(),
      })
      .eq("jogo_id", jogoParaMigrarHorario.id)
      .eq("situacao", "ativa")
      .eq("status_pagamento", "pendente")
      .not("prazo_pagamento", "is", null);
  }

  const configDepois = extrairConfigGrupo(atualizado.config);

  // Não altera inscrições já registradas em lista aberta: preserva o que passou
  // e avisa o ADM que as novas regras passam a valer para novas inscrições/convidados.
  const mudouRegraComLista =
    JSON.stringify(configAntes.formas_pagamento_aceitas ?? []) !==
      JSON.stringify(configDepois.formas_pagamento_aceitas ?? []) ||
    configAntes.hora_prazo_pagamento !== configDepois.hora_prazo_pagamento ||
    configAntes.hora_fechamento_lista !== configDepois.hora_fechamento_lista ||
    configAntes.hora_sorteio !== configDepois.hora_sorteio ||
    configAntes.dias_abertura_lista !== configDepois.dias_abertura_lista ||
    configAntes.convidados_ativo !== configDepois.convidados_ativo ||
    configAntes.convidados_limite_por_membro !==
      configDepois.convidados_limite_por_membro ||
    configAntes.promover_suplente_antes_prazo !==
      configDepois.promover_suplente_antes_prazo ||
    configAntes.credito_cancelamento_ativo !==
      configDepois.credito_cancelamento_ativo ||
    configAntes.tempo_partida_minutos !== configDepois.tempo_partida_minutos ||
    configAntes.limite_gols !== configDepois.limite_gols ||
    configAntes.regra_empate !== configDepois.regra_empate ||
    configAntes.ordem_inicio_partidas !== configDepois.ordem_inicio_partidas;

  const mudouRegraPartida =
    configAntes.tempo_partida_minutos !== configDepois.tempo_partida_minutos ||
    configAntes.limite_gols !== configDepois.limite_gols ||
    configAntes.regra_empate !== configDepois.regra_empate ||
    configAntes.ordem_inicio_partidas !== configDepois.ordem_inicio_partidas;

  let avisoListaAberta: string | null = null;
  let partidaEmAndamento = false;
  let avisoPartidaEmAndamento: string | null = null;

  if (mudouRegraComLista || mudouRegraPartida) {
    const [sorteioAtivoRes, partidaAtivaRes] = await Promise.all([
      mudouRegraComLista
        ? db
            .from("sorteios")
            .select("id, jogos!inner(grupo_id, status)")
            .eq("jogos.grupo_id", grupoId)
            .in("jogos.status", ["aberto", "fechado"])
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      mudouRegraPartida
        ? db
            .from("partidas")
            .select("id, jogos!inner(grupo_id, partidas_encerradas_em)")
            .eq("jogos.grupo_id", grupoId)
            .is("jogos.partidas_encerradas_em", null)
            .in("status", ["em_andamento", "pausada"])
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (sorteioAtivoRes.data) {
      avisoListaAberta =
        "Atenção: já existe sorteio gerado neste jogo. Quem já estava inscrito mantém o registro anterior; as novas alterações valem para a sequência da rodada.";
    }
    if (partidaAtivaRes.data) {
      partidaEmAndamento = true;
      avisoPartidaEmAndamento =
        "Há uma partida ocorrendo agora. As novas regras passarão a valer a partir da próxima partida.";
    }
  }

  await executarEmBackground("GRUPO_CONFIG_ATUALIZADO", async () => {
    await registrarLog({
      grupoId,
      usuarioId: auth.dados.usuario.id,
      acao: "grupo_atualizado",
      entidade: "grupos",
      entidadeId: grupoId,
      antes: { nome: atual.nome, ...configAntes },
      depois: { nome: atualizado.nome, ...configDepois },
    });
  });

  return jsonOk({
    ok: true,
    avisoListaAberta,
    partidaEmAndamento,
    avisoPartidaEmAndamento,
    grupo: {
      id: atualizado.id,
      nome: atualizado.nome,
      codigo_convite: atualizado.codigo_convite,
      fuso: atualizado.fuso,
      criado_em: atualizado.criado_em,
      config: configDepois,
    },
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
