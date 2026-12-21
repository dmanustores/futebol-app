import { PIX_MENSAGENS, tomDoPlano } from "@/src/domain/mensagens-catalogo";
import {
  inferirContentTypePorExtensao,
  normalizarCodigoPix,
  validarAssinaturaArquivoComprovante,
  validarCodigoPixE2E,
  validarJanelaTemporalPix,
} from "@/src/domain/pix";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import {
  MAX_BYTES_COMPROVANTE,
  registrarComprovanteSchema,
} from "@/src/schemas/pagamentos";
import { executarEmBackground } from "@/src/server/background";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { agendarRegistroFalhaPagamentoPix } from "@/src/server/radar-erros";
import {
  baixarComprovanteStorage,
  removerComprovanteStorage,
} from "@/src/server/storage";
import {
  analisarComprovanteAutomatico,
  avaliarAnaliseComprovante,
  montarAlertaAdmComprovante,
  verificarTokenValidacaoComprovante,
} from "@/src/server/validar-comprovante-ia";

/**
 * POST /api/inscricoes/[inscricaoId]/comprovante
 * PRD 6.2: o próprio jogador registra código da transação (E2EID padrão BACEN),
 * data/hora do Pix e arquivo validado.
 * O servidor valida formato E2EID, janela temporal, unicidade do código,
 * existência/assinatura real do arquivo no Storage e conteúdo do comprovante via IA.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const { inscricaoId } = await context.params;
  const db = getDb();

  const [auth, bodyRes, inscRes] = await Promise.all([
    exigirSessao(),
    request.json().catch(() => null),
    db
      .from("inscricoes")
      .select(
        "id, jogo_id, tipo, situacao, eh_convidado, convidado_nome, forma_pagamento, status_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), jogos!inner(id, valor, data_hora, status, grupos!inner(config))",
      )
      .eq("id", inscricaoId)
      .maybeSingle(),
  ]);

  if (!auth.ok) return auth.resposta;
  const rota = `/api/inscricoes/${inscricaoId}/comprovante`;
  let grupoIdRadar: string | null = null;
  let jogadorRadar: string | null = auth.dados.nome;

  const responderErroPix = (
    mensagem: string,
    statusHttp: number,
    codigo: string,
    detalhes?: Record<string, string | number | boolean | null | undefined>,
    registrarNoRadar = false,
  ) => {
    if (registrarNoRadar) {
      agendarRegistroFalhaPagamentoPix({
        etapa: "registrar",
        statusHttp,
        codigo,
        mensagem,
        rota,
        usuarioId: auth.dados.id,
        grupoId: grupoIdRadar,
        inscricaoId,
        jogador: jogadorRadar,
        detalhes,
      });
    }
    return jsonErro(mensagem, statusHttp, codigo);
  };

  if (!bodyRes) return responderErroPix("json_invalido", 400, "json_invalido");

  const parsed = registrarComprovanteSchema.safeParse(bodyRes);
  if (!parsed.success) {
    return responderErroPix(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const validacaoE2e = validarCodigoPixE2E(parsed.data.codigo_transacao);
  if (!validacaoE2e.valido) {
    return responderErroPix(validacaoE2e.erro, 400, "codigo_pix_invalido", {
      "Código informado": parsed.data.codigo_transacao.slice(0, 60),
    });
  }

  if (inscRes.error) return jsonErro("falha_banco", 500);
  const insc = inscRes.data;
  if (!insc || insc.situacao !== "ativa") {
    return jsonErro("inscricao_nao_encontrada", 404);
  }

  const membroRaw = insc.eh_convidado ? insc.convidado_por : insc.membro;
  const membro = Array.isArray(membroRaw) ? membroRaw[0] : membroRaw;
  const usuarioRel = membro?.usuarios
    ? Array.isArray(membro.usuarios)
      ? membro.usuarios[0]
      : membro.usuarios
    : null;
  const nomeJogador = insc.eh_convidado
    ? [insc.convidado_nome, usuarioRel?.nome].filter(Boolean).join(" ")
    : (usuarioRel?.nome ?? null);
  const apelidoJogador = insc.eh_convidado
    ? [insc.convidado_nome, membro?.apelido].filter(Boolean).join(" ")
    : (membro?.apelido ?? null);
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;
  const grupoRel = jogo?.grupos
    ? Array.isArray(jogo.grupos)
      ? jogo.grupos[0]
      : jogo.grupos
    : null;

  const configGrupo = extrairConfigGrupo(grupoRel?.config);
  const tom = tomDoPlano(configGrupo.plano ?? "pro");
  grupoIdRadar = membro?.grupo_id ?? null;
  jogadorRadar = apelidoJogador ?? nomeJogador ?? auth.dados.nome;

  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  if (configGrupo.mp_pix_ativo) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      "Com o Pix automático do Mercado Pago ativo neste grupo, o pagamento Pix é feito diretamente pelo QR Code do Mercado Pago.",
      409,
      "pix_manual_desativado_mp",
    );
  }

  const prefixoEsperado = `${membro.grupo_id}/${insc.jogo_id}/${inscricaoId}/`;
  const sufixoPath = parsed.data.comprovante_path.startsWith(prefixoEsperado)
    ? parsed.data.comprovante_path.slice(prefixoEsperado.length)
    : "";
  const regexNomeArquivoComprovante =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|pdf)$/i;

  if (!regexNomeArquivoComprovante.test(sufixoPath)) {
    return jsonErro("Caminho do comprovante inválido.", 400, "path_invalido");
  }

  if (!["aberto", "fechado", "sorteado"].includes(jogo.status)) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      "Este jogo não está aceitando envio de comprovantes.",
      409,
      "jogo_nao_aceita_comprovante",
      { "Status jogo": jogo.status },
    );
  }

  if (insc.tipo !== "titular") {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      "Apenas jogadores na lista de titulares podem enviar comprovante Pix. Suplentes só pagam caso sejam promovidos para a lista titular.",
      409,
      "suplente_nao_paga",
      { "Tipo inscrição": insc.tipo },
    );
  }

  if (insc.forma_pagamento !== "pix") {
    return responderErroPix(
      PIX_MENSAGENS.naoMarcadoComoPix(tom),
      409,
      "forma_nao_pix",
      { "Forma atual": insc.forma_pagamento },
    );
  }

  if (insc.status_pagamento === "pago") {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      "Esta inscrição já possui um pagamento confirmado.",
      409,
      "ja_pago",
    );
  }

  const extrasIds = Array.from(
    new Set(
      (parsed.data.inscricoes_adicionais_ids ?? []).filter(
        (id) => id !== inscricaoId,
      ),
    ),
  );

  let extrasValidadas: Array<{
    id: string;
    status_pagamento: string;
    apelido: string;
  }> = [];

  if (extrasIds.length > 0) {
    const { data: extrasRows, error: erroExtras } = await db
      .from("inscricoes")
      .select(
        "id, jogo_id, situacao, tipo, forma_pagamento, status_pagamento, eh_convidado, convidado_nome, membro:membros!inscricoes_membro_id_fkey(apelido)",
      )
      .in("id", extrasIds);

    if (erroExtras) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return jsonErro("falha_banco", 500);
    }

    const rows = extrasRows ?? [];
    if (rows.length !== extrasIds.length) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return jsonErro(
        "Uma ou mais vagas selecionadas não foram encontradas.",
        404,
        "inscricao_adicional_invalida",
      );
    }

    for (const extra of rows) {
      if (extra.jogo_id !== insc.jogo_id || extra.situacao !== "ativa") {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return jsonErro(
          "Todas as vagas do Pix conjunto precisam estar ativas no mesmo jogo.",
          409,
          "inscricao_adicional_invalida",
        );
      }
      if (extra.tipo !== "titular") {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return jsonErro(
          "Apenas membros/convidados titulares com Pix pendente podem ser incluídos no Pix conjunto.",
          409,
          "suplente_nao_permitido",
        );
      }
      if (extra.forma_pagamento !== "pix") {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return jsonErro(
          "Todas as vagas selecionadas precisam estar com forma de pagamento Pix.",
          409,
          "forma_nao_pix",
        );
      }
      if (extra.status_pagamento === "pago") {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return jsonErro(
          "Uma das vagas selecionadas já está com o pagamento confirmado.",
          409,
          "ja_pago",
        );
      }
    }

    extrasValidadas = rows.map((extra) => {
      const mExtra = Array.isArray(extra.membro)
        ? extra.membro[0]
        : extra.membro;
      return {
        id: extra.id,
        status_pagamento: extra.status_pagamento,
        apelido: extra.eh_convidado
          ? (extra.convidado_nome ?? "Convidado")
          : (mExtra?.apelido ?? "Jogador"),
      };
    });
  }

  const quantidadeVagas = 1 + extrasValidadas.length;
  const valorUnitario = Number(jogo.valor);
  const valorTotalEsperado = Number(
    (valorUnitario * quantidadeVagas).toFixed(2),
  );

  const contentType = inferirContentTypePorExtensao(
    parsed.data.comprovante_path,
  );
  if (!contentType) {
    return jsonErro(
      PIX_MENSAGENS.formatoNaoAceito(tom),
      400,
      "formato_invalido",
    );
  }

  const dataInformada = new Date(parsed.data.data_hora_pix);
  const validacaoTempo = validarJanelaTemporalPix({
    dataInformada,
    dataE2EUtc: validacaoE2e.dataUtc,
    dataHoraJogo: new Date(jogo.data_hora),
    tom,
  });

  if (!validacaoTempo.valido) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      validacaoTempo.erro ?? PIX_MENSAGENS.dataHoraInvalida(tom),
      422,
      "data_pix_invalida",
      {
        "Data informada": parsed.data.data_hora_pix,
        "Data jogo": jogo.data_hora,
        "Código E2E": validacaoE2e.codigo,
      },
      true,
    );
  }

  // Bloqueia reutilização do mesmo código E2EID em outro pagamento ou lote ativo
  const [{ data: duplicado }, { data: loteDuplicado }] = await Promise.all([
    db
      .from("pagamentos")
      .select("id")
      .ilike("codigo_transacao", validacaoE2e.codigo)
      .eq("contestado", false)
      .eq("estornado", false)
      .limit(1)
      .maybeSingle(),
    db
      .from("pagamentos_pix_lotes")
      .select("id")
      .ilike("codigo_transacao", validacaoE2e.codigo)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle(),
  ]);

  if (duplicado || loteDuplicado) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      PIX_MENSAGENS.codigoDuplicado(tom),
      409,
      "codigo_pix_duplicado",
      { "Código E2E": validacaoE2e.codigo },
    );
  }

  // Baixa e valida o arquivo real no Storage (impede burla sem upload ou arquivo falsificado)
  const bytesArquivo = await baixarComprovanteStorage(
    parsed.data.comprovante_path,
  );
  if (!bytesArquivo || bytesArquivo.length === 0) {
    return responderErroPix(
      PIX_MENSAGENS.arquivoAusenteServidor(tom),
      400,
      "arquivo_ausente",
      { "Path": parsed.data.comprovante_path },
      true,
    );
  }

  if (
    bytesArquivo.length > MAX_BYTES_COMPROVANTE ||
    !validarAssinaturaArquivoComprovante(bytesArquivo, contentType)
  ) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return responderErroPix(
      PIX_MENSAGENS.arquivoCorrompido(tom),
      422,
      "arquivo_invalido",
      {
        "Tipo arquivo": contentType,
        "Tamanho bytes": bytesArquivo.length,
      },
      true,
    );
  }

  // Validação do conteúdo do comprovante:
  // Se o arquivo já foi validado em `/comprovante/analisar` (mesmo SHA-256 + assinatura HMAC),
  // reaproveita o resultado sem chamar a IA duas vezes. Caso contrário, analisa agora no servidor.
  const tokenVerificado = parsed.data.token_validacao
    ? verificarTokenValidacaoComprovante({
        token: parsed.data.token_validacao,
        inscricaoId,
        bytes: bytesArquivo,
      })
    : null;

  let pagadorComprovante: string | null = null;
  let alertaAdm: string | null = null;

  const podeReaproveitarToken =
    Boolean(tokenVerificado) &&
    typeof tokenVerificado?.valor_comprovante === "number" &&
    Number.isFinite(tokenVerificado.valor_comprovante) &&
    tokenVerificado.valor_comprovante > 0;

  if (tokenVerificado && podeReaproveitarToken) {
    const valorToken = tokenVerificado.valor_comprovante as number;
    if (
      tokenVerificado.codigo_transacao &&
      tokenVerificado.codigo_valido_e2e &&
      normalizarCodigoPix(tokenVerificado.codigo_transacao).toUpperCase() !==
        validacaoE2e.codigo.toUpperCase()
    ) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return responderErroPix(
        PIX_MENSAGENS.codigoNaoConfere(tom),
        422,
        "comprovante_rejeitado",
        {
          "E2E informado": validacaoE2e.codigo,
          "E2E token": tokenVerificado.codigo_transacao,
        },
      );
    }
    if (extrasValidadas.length > 0 && !tokenVerificado.codigo_valido_e2e) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return responderErroPix(
        "Para pagamento conjunto, envie um comprovante com o ID da transação (E2EID) legível.",
        422,
        "comprovante_rejeitado",
        {
          "Quantidade vagas": quantidadeVagas,
          "E2E token": tokenVerificado.codigo_transacao ?? null,
        },
      );
    }
    if (valorToken < valorTotalEsperado - 0.01) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return responderErroPix(
        PIX_MENSAGENS.valorMenor(
          tom,
          valorToken.toFixed(2).replace(".", ","),
          valorTotalEsperado.toFixed(2).replace(".", ","),
        ),
        422,
        "comprovante_rejeitado",
        {
          "Valor esperado": valorTotalEsperado,
          "Valor lido": valorToken,
          "Quantidade vagas": quantidadeVagas,
        },
      );
    }
    pagadorComprovante = tokenVerificado.pagador_nome ?? null;
    alertaAdm =
      extrasValidadas.length > 0
        ? montarAlertaAdmComprovante({
            pagadorComprovante: tokenVerificado.pagador_nome ?? null,
            nomeJogador,
            apelidoJogador,
            valorComprovante: valorToken,
            valorEsperado: valorTotalEsperado,
            codigoValidoE2e: Boolean(tokenVerificado.codigo_valido_e2e),
          })
        : (tokenVerificado.alerta_adm ?? null);
  } else {
    try {
      const analise = await analisarComprovanteAutomatico(
        bytesArquivo,
        contentType,
        valorTotalEsperado,
        tom,
      );
      const avaliacao = avaliarAnaliseComprovante({
        analise,
        valorEsperado: valorTotalEsperado,
        chavePixGrupo: configGrupo.chave_pix,
        codigoInformado: validacaoE2e.codigo,
        tom,
      });

      if (!avaliacao.valido) {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return responderErroPix(
          avaliacao.erro ?? PIX_MENSAGENS.naoEhComprovanteFallback(tom),
          422,
          "comprovante_rejeitado",
          {
            Provedor: analise.provedor,
            "Valor esperado": valorTotalEsperado,
            "Valor lido": analise.valor,
            "É Pix": analise.eh_comprovante_pix,
            "Status lido": analise.status,
            "E2EID lido": analise.codigo_transacao,
            "Destinatário lido": analise.destinatario_nome,
            "Motivo análise": analise.motivo_rejeicao,
          },
        );
      }
      if (extrasValidadas.length > 0 && !analise.codigo_valido_e2e) {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return responderErroPix(
          "Para pagamento conjunto, envie um comprovante com o ID da transação (E2EID) legível.",
          422,
          "comprovante_rejeitado",
          {
            "Quantidade vagas": quantidadeVagas,
            "E2EID lido": analise.codigo_transacao,
          },
        );
      }
      pagadorComprovante = analise.pagador_nome ?? null;
      alertaAdm = montarAlertaAdmComprovante({
        pagadorComprovante: analise.pagador_nome,
        nomeJogador,
        apelidoJogador,
        valorComprovante: analise.valor,
        valorEsperado: valorTotalEsperado,
        codigoValidoE2e: analise.codigo_valido_e2e,
      });
    } catch (err) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return responderErroPix(
        err instanceof Error
          ? err.message
          : "Não foi possível validar o comprovante no momento. Tente novamente.",
        503,
        "falha_validacao",
        {
          "Tipo arquivo": contentType,
          "Valor esperado": valorTotalEsperado,
        },
        true,
      );
    }
  }

  const dataHoraPixIso = (
    validacaoTempo.dataCorrigidaUtc ?? dataInformada
  ).toISOString();
  const alertaAdmFinal =
    [alertaAdm, validacaoTempo.alertaAdm].filter(Boolean).join(" ") || null;
  const ehPixConjunto = extrasValidadas.length > 0;
  let loteId: string | null = null;

  if (ehPixConjunto) {
    const { data: lote, error: erroLote } = await db
      .from("pagamentos_pix_lotes")
      .insert({
        jogo_id: insc.jogo_id,
        codigo_transacao: validacaoE2e.codigo,
        valor_comprovante: valorTotalEsperado,
        quantidade_vagas: quantidadeVagas,
        enviado_por: auth.dados.id,
        ativo: true,
      })
      .select("id")
      .single();

    if (erroLote || !lote) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      if (erroLote?.code === "23505") {
        return jsonErro(
          PIX_MENSAGENS.codigoDuplicado(tom),
          409,
          "codigo_pix_duplicado",
        );
      }
      return jsonErro(
        "Não foi possível registrar o lote do Pix conjunto.",
        500,
        "falha_banco",
      );
    }
    loteId = lote.id;
  }

  const registrosPagamentos = [
    {
      inscricao_id: inscricaoId,
      valor: valorUnitario,
      codigo_transacao: validacaoE2e.codigo,
      data_hora_pix: dataHoraPixIso,
      comprovante_path: parsed.data.comprovante_path,
      pagador_comprovante: pagadorComprovante,
      alerta_adm: alertaAdmFinal,
      pix_conjunto_lote_id: loteId,
      pix_conjunto_ressalva: ehPixConjunto,
      enviado_por: auth.dados.id,
    },
    ...extrasValidadas.map((extra) => ({
      inscricao_id: extra.id,
      valor: valorUnitario,
      codigo_transacao: validacaoE2e.codigo,
      data_hora_pix: dataHoraPixIso,
      comprovante_path: parsed.data.comprovante_path,
      pagador_comprovante: pagadorComprovante,
      alerta_adm: null,
      pix_conjunto_lote_id: loteId,
      pix_conjunto_ressalva: true,
      enviado_por: auth.dados.id,
    })),
  ];

  const { data: pagamentosInseridos, error: erroInsert } = await db
    .from("pagamentos")
    .insert(registrosPagamentos)
    .select("id, inscricao_id, valor, codigo_transacao, data_hora_pix, criado_em");

  const pagamento = pagamentosInseridos?.[0] ?? null;

  if (erroInsert || !pagamento) {
    if (loteId) {
      await db.from("pagamentos_pix_lotes").delete().eq("id", loteId);
    }
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    if (erroInsert?.code === "23505") {
      if (erroInsert.message?.includes("idx_pagamentos_inscricao_ativa_unica")) {
        return jsonErro(
          ehPixConjunto
            ? "Uma das vagas selecionadas já possui pagamento confirmado."
            : "Esta inscrição já possui um pagamento confirmado.",
          409,
          "ja_pago",
        );
      }
      return jsonErro(
        "Este código de transação Pix já foi utilizado em outro pagamento.",
        409,
        "codigo_pix_duplicado",
      );
    }
    return jsonErro("Não foi possível registrar o comprovante.", 500, "falha_banco");
  }

  const todasInscricoesIds = [inscricaoId, ...extrasValidadas.map((e) => e.id)];
  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ status_pagamento: "pago" })
    .in("id", todasInscricoesIds);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await executarEmBackground("COMPROVANTE_ENVIADO", async () => {
    await registrarLog({
      grupoId: membro.grupo_id,
      usuarioId: auth.dados.id,
      acao: "comprovante_enviado",
      entidade: "pagamentos",
      entidadeId: pagamento.id,
      antes: { status_pagamento: insc.status_pagamento },
      depois: {
        status_pagamento: "pago",
        codigo_transacao: pagamento.codigo_transacao,
        valor: valorTotalEsperado,
        pix_conjunto: ehPixConjunto,
        quantidade_vagas: quantidadeVagas,
        inscricoes_ids: todasInscricoesIds,
      },
    });
  });

  return jsonOk(
    {
      ok: true,
      pagamento,
      pix_conjunto: ehPixConjunto,
      quantidade_vagas: quantidadeVagas,
    },
    201,
  );
}
