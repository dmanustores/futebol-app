import { after } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { calcularPrazoPagamentoPromocao } from "@/src/domain/inscricao";
import {
  avaliarElegibilidadeMensalista,
  type StatusMensalidadeMembro,
  type TipoCobrancaMembro,
} from "@/src/domain/mensalidades";
import { obterPartesNoFuso } from "@/src/domain/tempo";
import {
  calcularLimitesListaGrupo,
  extrairConfigGrupo,
  normalizarFormasPagamentoAceitas,
} from "@/src/schemas/grupos";
import { criarInscricaoSchema } from "@/src/schemas/jogos";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirSessao,
  jsonErro,
  jsonOk,
  obterMembroDoGrupo,
  obterPermissoesDoGrupo,
  verificarPermissaoMembro,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";
import {
  obterContextoPlanoGrupo,
  respostaListaBloqueadaPlano,
} from "@/src/server/planos";
import { compactarOrdensAtivasJogo } from "@/src/server/recalcular-lista";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";
import { executarTickGrupo } from "@/src/server/tick";

const MENSAGENS_ERRO_RPC: Record<string, { texto: string; status: number }> = {
  jogo_nao_encontrado: { texto: "Jogo não encontrado.", status: 404 },
  lista_nao_aberta: {
    texto: "A lista não está aberta para inscrições no momento.",
    status: 409,
  },
  membro_nao_ativo: {
    texto: "Você precisa ser membro ativo do grupo para se inscrever.",
    status: 403,
  },
  ja_inscrito: { texto: "Você já está inscrito neste jogo.", status: 409 },
  lista_lotada: {
    texto: "A lista já atingiu o limite de 20 inscritos.",
    status: 409,
  },
  forma_pagamento_invalida: {
    texto: "Forma de pagamento inválida.",
    status: 400,
  },
};

export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = criarInscricaoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const [jogoRes, sessaoRes] = await Promise.all([
    db
      .from("jogos")
      .select("id, grupo_id, data_hora, status")
      .eq("id", jogoId)
      .maybeSingle(),
    exigirSessao(),
  ]);

  if (!sessaoRes.ok) return sessaoRes.resposta;
  const { data: jogo, error: erroJogo } = jogoRes;
  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const agora = new Date();
  const [membroEncontrado, permissoesGrupo, tick] = await Promise.all([
    obterMembroDoGrupo(jogo.grupo_id, sessaoRes.dados.id),
    obterPermissoesDoGrupo(jogo.grupo_id),
    executarTickGrupo(jogo.grupo_id, agora),
  ]);

  const auth = verificarPermissaoMembro(
    sessaoRes.dados,
    membroEncontrado,
    "membro",
  );
  if (!auth.ok) return auth.resposta;

  const ctxPlano = await obterContextoPlanoGrupo(jogo.grupo_id);
  if (ctxPlano?.situacao.listaBloqueada) {
    return respostaListaBloqueadaPlano();
  }

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    permissoesGrupo,
  );
  const ehAdm = temPermissaoGestao(ctxPerm, "lista.inscritos");

  let membroAlvoId: string;
  let inscricaoPorAdm = false;

  if (parsed.data.membroId && parsed.data.membroId !== auth.dados.membro?.id) {
    if (!ehAdm) {
      return jsonErro(
        "Apenas ADM ou superadmin pode inscrever outro membro na lista.",
        403,
        "sem_permissao",
      );
    }

    const { data: membroAlvo, error: erroMembroAlvo } = await db
      .from("membros")
      .select("id, status")
      .eq("id", parsed.data.membroId)
      .eq("grupo_id", jogo.grupo_id)
      .maybeSingle();

    if (erroMembroAlvo) return jsonErro("falha_banco", 500);
    if (!membroAlvo || membroAlvo.status !== "ativo") {
      return jsonErro(
        "O membro selecionado não está ativo neste grupo.",
        404,
        "membro_nao_ativo",
      );
    }

    membroAlvoId = membroAlvo.id;
    inscricaoPorAdm = true;
  } else {
    const membro = auth.dados.membro;
    if (membro && membro.status === "ativo") {
      membroAlvoId = membro.id;
    } else if (auth.dados.usuario.is_superadmin) {
      // Superadmin em modo superadmin pode entrar direto na lista de um grupo recém-criado
      if (membro) {
        const { error: erroAtivar } = await db
          .from("membros")
          .update({ status: "ativo", papel_adm: true })
          .eq("id", membro.id);

        if (erroAtivar) {
          return jsonErro("falha_banco", 500, undefined, erroAtivar);
        }
        membroAlvoId = membro.id;
      } else {
        const apelidoPadrao =
          auth.dados.usuario.nome.trim().split(/\s+/)[0]?.slice(0, 40) ||
          auth.dados.usuario.nome.trim().slice(0, 40);
        const { data: novoMembro, error: erroCriarMembro } = await db
          .from("membros")
          .insert({
            usuario_id: auth.dados.usuario.id,
            grupo_id: jogo.grupo_id,
            apelido: apelidoPadrao.length >= 2 ? apelidoPadrao : "Superadmin",
            posicao: "linha",
            status: "ativo",
            papel_adm: true,
            papel_fiscal: false,
          })
          .select("id")
          .single();

        if (erroCriarMembro || !novoMembro) {
          return jsonErro(
            "Não foi possível vincular seu perfil ao grupo.",
            500,
            "falha_banco",
            erroCriarMembro,
          );
        }
        membroAlvoId = novoMembro.id;
      }
    } else {
      return jsonErro(
        "Você precisa ser membro ativo deste grupo para se inscrever na lista.",
        403,
        "membro_nao_ativo",
      );
    }
  }

  const grupo = tick.grupo;
  const configGrupo = extrairConfigGrupo(grupo?.config);
  const fusoGrupo = grupo?.fuso || "America/Sao_Paulo";

  const { data: membroCobrancaRow } = await db
    .from("membros")
    .select("tipo_cobranca")
    .eq("id", membroAlvoId)
    .maybeSingle();

  const tipoCobrancaMembro = (
    membroCobrancaRow?.tipo_cobranca === "mensalista" ? "mensalista" : "avulso"
  ) as TipoCobrancaMembro;

  let formaPagamentoEfetiva: "pix" | "dinheiro" | "cartao" | "mensalidade" =
    parsed.data.forma_pagamento;
  let entradaComoMensalista = false;

  if (
    configGrupo.mensalidade_ativa &&
    tipoCobrancaMembro === "mensalista" &&
    !parsed.data.optar_avulso
  ) {
    const dataJogo = new Date(jogo.data_hora);
    const partesJogo = obterPartesNoFuso(dataJogo, fusoGrupo);
    const { data: mensalidadeRow } = await db
      .from("mensalidades_membros")
      .select("status")
      .eq("grupo_id", jogo.grupo_id)
      .eq("membro_id", membroAlvoId)
      .eq("ano", partesJogo.ano)
      .eq("mes", partesJogo.mes)
      .maybeSingle();

    const elegibilidade = avaliarElegibilidadeMensalista({
      mensalidadeAtiva: true,
      tipoCobranca: tipoCobrancaMembro,
      statusMensalidade: (mensalidadeRow?.status ?? "pendente") as StatusMensalidadeMembro,
      diaVencimento: configGrupo.dia_vencimento_mensalidade,
      agora,
      dataJogo,
      fuso: fusoGrupo,
    });

    if (elegibilidade.modo === "mensalidade_vencida") {
      return jsonErro(
        `Sua mensalidade de ${String(elegibilidade.mes).padStart(2, "0")}/${elegibilidade.ano} venceu no dia ${elegibilidade.diaVencimento}. Quite a mensalidade ou opte por pagar como avulso neste jogo.`,
        403,
        "mensalidade_vencida",
      );
    }

    if (elegibilidade.modo === "mensalista_liberado") {
      formaPagamentoEfetiva = "mensalidade";
      entradaComoMensalista = true;
    }
  }

  const formasAceitas = normalizarFormasPagamentoAceitas(
    (grupo?.config as Record<string, unknown> | undefined)
      ?.formas_pagamento_aceitas,
  );
  if (!entradaComoMensalista && !formasAceitas.includes(parsed.data.forma_pagamento)) {
    return jsonErro(
      "Esta forma de pagamento não está habilitada neste grupo.",
      400,
      "forma_pagamento_nao_aceita",
    );
  }

  const rodada = calcularRodadaAtual(
    new Date(jogo.data_hora),
    grupo?.config,
    fusoGrupo,
  );

  const aposPrazoPagamento =
    agora.getTime() >= rodada.dataHoraPrazoPagamento.getTime();
  const prazoPagamentoInscricao = calcularPrazoPagamentoPromocao(
    agora,
    rodada.dataHoraPrazoPagamento,
    rodada.janelaSuplenteMinutos,
  );

  // Executa a função SQL transacional com SELECT ... FOR UPDATE na linha do jogo
  const { data: resultado, error: erroRpc } = await db.rpc("inscrever", {
    p_jogo_id: jogoId,
    p_membro_id: membroAlvoId,
    p_forma_pagamento: formaPagamentoEfetiva,
    p_prazo_pagamento: prazoPagamentoInscricao.toISOString(),
    p_apos_prazo_pagamento: aposPrazoPagamento,
  });

  if (erroRpc || !resultado) {
    return jsonErro("Não foi possível concluir sua inscrição.", 500, "falha_banco");
  }

  const res = resultado as {
    ok: boolean;
    erro?: string;
    codigo?: string;
    inscricao_id?: string;
    tipo?: "titular" | "suplente";
    ordem?: number;
    posicao?: "linha" | "goleiro";
    status_pagamento?: string;
    lista_fechou?: boolean;
  };

  if (!res.ok) {
    const limites = calcularLimitesListaGrupo(grupo?.config);
    if (res.erro === "lista_lotada") {
      return jsonErro(
        `A lista já atingiu o limite de ${limites.vagasTotais} inscritos.`,
        409,
        "lista_lotada",
      );
    }
    if (res.erro === "suplentes_lotados") {
      return jsonErro(
        `A fila de suplentes (${limites.vagasSuplentes} vagas) já está completa.`,
        409,
        "suplentes_lotados",
      );
    }
    const mapeado = MENSAGENS_ERRO_RPC[res.erro ?? ""] ?? {
      texto: "Não foi possível realizar a inscrição.",
      status: 400,
    };
    return jsonErro(mapeado.texto, mapeado.status, res.erro ?? "erro");
  }

  let statusPagamentoFinal = res.status_pagamento;
  let creditoUtilizadoId: string | null = null;

  // Mensalista não consome nem gera crédito de cancelamento avulso
  const { data: creditoDisp } = !entradaComoMensalista
    ? await db
        .from("creditos_membros")
        .select("id, valor")
        .eq("grupo_id", jogo.grupo_id)
        .eq("membro_id", membroAlvoId)
        .eq("status", "disponivel")
        .order("criado_em", { ascending: true })
        .limit(1)
        .maybeSingle()
    : { data: null };

  if (creditoDisp && res.inscricao_id) {
    const { data: creditoConsumido } = await db
      .from("creditos_membros")
      .update({
        status: "utilizado",
        utilizado_jogo_id: jogoId,
        utilizado_inscricao_id: res.inscricao_id,
        utilizado_em: agora.toISOString(),
      })
      .eq("id", creditoDisp.id)
      .eq("status", "disponivel")
      .select("id")
      .maybeSingle();

    if (creditoConsumido) {
      await db
        .from("inscricoes")
        .update({
          status_pagamento: "pago",
          credito_utilizado_id: creditoConsumido.id,
          prazo_pagamento: null,
        })
        .eq("id", res.inscricao_id);

      statusPagamentoFinal = "pago";
      creditoUtilizadoId = creditoConsumido.id;
    }
  }

  let ordemFinal = res.ordem;
  if (res.inscricao_id) {
    const mapaOrdens = await compactarOrdensAtivasJogo(jogoId);
    ordemFinal = mapaOrdens.get(res.inscricao_id) ?? res.ordem;
  }

  after(async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: inscricaoPorAdm ? "inscricao_criada_adm" : "inscricao_criada",
      entidade: "inscricoes",
      entidadeId: res.inscricao_id ?? null,
      depois: {
        jogo_id: jogoId,
        membro_id: membroAlvoId,
        por_adm: inscricaoPorAdm,
        tipo: res.tipo,
        ordem: ordemFinal,
        posicao: res.posicao,
        forma_pagamento: parsed.data.forma_pagamento,
        status_pagamento: statusPagamentoFinal,
        credito_utilizado_id: creditoUtilizadoId,
      },
    });
  });

  if (res.tipo === "titular") {
    await marcarSorteioDesatualizadoSeConfirmado(
      jogoId,
      jogo.grupo_id,
      auth.dados.usuario.id,
    );
  }

  return jsonOk(
    {
      ok: true,
      inscricao: {
        id: res.inscricao_id,
        tipo: res.tipo,
        ordem: ordemFinal,
        posicao: res.posicao,
        forma_pagamento: parsed.data.forma_pagamento,
        status_pagamento: statusPagamentoFinal,
        credito_utilizado: Boolean(creditoUtilizadoId),
      },
      lista_fechou: Boolean(res.lista_fechou),
    },
    201,
  );
}
