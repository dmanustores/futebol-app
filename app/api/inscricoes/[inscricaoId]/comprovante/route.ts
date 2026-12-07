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
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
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
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { inscricaoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = registrarComprovanteSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const validacaoE2e = validarCodigoPixE2E(parsed.data.codigo_transacao);
  if (!validacaoE2e.valido) {
    return jsonErro(validacaoE2e.erro, 400, "codigo_pix_invalido");
  }

  const db = getDb();
  const { data: insc, error } = await db
    .from("inscricoes")
    .select(
      "id, jogo_id, situacao, eh_convidado, convidado_nome, forma_pagamento, status_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), jogos!inner(id, valor, data_hora, grupos!inner(config))",
    )
    .eq("id", inscricaoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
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

  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  if (insc.forma_pagamento !== "pix") {
    return jsonErro(
      PIX_MENSAGENS.naoMarcadoComoPix(tom),
      409,
      "forma_nao_pix",
    );
  }

  if (insc.status_pagamento === "pago") {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return jsonErro(
      "Esta inscrição já possui um pagamento confirmado.",
      409,
      "ja_pago",
    );
  }

  const prefixoEsperado = `${membro.grupo_id}/${insc.jogo_id}/${inscricaoId}/`;
  if (!parsed.data.comprovante_path.startsWith(prefixoEsperado)) {
    return jsonErro("Caminho do comprovante inválido.", 400, "path_invalido");
  }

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
    return jsonErro(
      validacaoTempo.erro ?? PIX_MENSAGENS.dataHoraInvalida(tom),
      422,
      "data_pix_invalida",
    );
  }

  // Bloqueia reutilização do mesmo código E2EID em outro pagamento válido
  const { data: duplicado } = await db
    .from("pagamentos")
    .select("id")
    .ilike("codigo_transacao", validacaoE2e.codigo)
    .eq("contestado", false)
    .eq("estornado", false)
    .limit(1)
    .maybeSingle();

  if (duplicado) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return jsonErro(
      PIX_MENSAGENS.codigoDuplicado(tom),
      409,
      "codigo_pix_duplicado",
    );
  }

  // Baixa e valida o arquivo real no Storage (impede burla sem upload ou arquivo falsificado)
  const bytesArquivo = await baixarComprovanteStorage(
    parsed.data.comprovante_path,
  );
  if (!bytesArquivo || bytesArquivo.length === 0) {
    return jsonErro(
      PIX_MENSAGENS.arquivoAusenteServidor(tom),
      400,
      "arquivo_ausente",
    );
  }

  if (
    bytesArquivo.length > MAX_BYTES_COMPROVANTE ||
    !validarAssinaturaArquivoComprovante(bytesArquivo, contentType)
  ) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    return jsonErro(
      PIX_MENSAGENS.arquivoCorrompido(tom),
      422,
      "arquivo_invalido",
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

  if (tokenVerificado) {
    if (
      tokenVerificado.codigo_transacao &&
      tokenVerificado.codigo_valido_e2e &&
      normalizarCodigoPix(tokenVerificado.codigo_transacao).toUpperCase() !==
        validacaoE2e.codigo.toUpperCase()
    ) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return jsonErro(
        PIX_MENSAGENS.codigoNaoConfere(tom),
        422,
        "comprovante_rejeitado",
      );
    }
    pagadorComprovante = tokenVerificado.pagador_nome ?? null;
    alertaAdm = tokenVerificado.alerta_adm ?? null;
  } else {
    try {
      const analise = await analisarComprovanteAutomatico(
        bytesArquivo,
        contentType,
        Number(jogo.valor),
        tom,
      );
      const avaliacao = avaliarAnaliseComprovante({
        analise,
        valorEsperado: Number(jogo.valor),
        chavePixGrupo: configGrupo.chave_pix,
        codigoInformado: validacaoE2e.codigo,
        tom,
      });

      if (!avaliacao.valido) {
        await removerComprovanteStorage(parsed.data.comprovante_path).catch(
          () => undefined,
        );
        return jsonErro(
          avaliacao.erro ?? PIX_MENSAGENS.naoEhComprovanteFallback(tom),
          422,
          "comprovante_rejeitado",
        );
      }
      pagadorComprovante = analise.pagador_nome ?? null;
      alertaAdm = montarAlertaAdmComprovante({
        pagadorComprovante: analise.pagador_nome,
        nomeJogador,
        apelidoJogador,
        valorComprovante: analise.valor,
        valorEsperado: Number(jogo.valor),
      });
    } catch (err) {
      await removerComprovanteStorage(parsed.data.comprovante_path).catch(
        () => undefined,
      );
      return jsonErro(
        err instanceof Error
          ? err.message
          : "Não foi possível validar o comprovante no momento. Tente novamente.",
        503,
        "falha_validacao",
      );
    }
  }

  const dataHoraPixIso = dataInformada.toISOString();

  const { data: pagamento, error: erroInsert } = await db
    .from("pagamentos")
    .insert({
      inscricao_id: inscricaoId,
      valor: Number(jogo.valor),
      codigo_transacao: validacaoE2e.codigo,
      data_hora_pix: dataHoraPixIso,
      comprovante_path: parsed.data.comprovante_path,
      pagador_comprovante: pagadorComprovante,
      alerta_adm: alertaAdm,
      enviado_por: auth.dados.id,
    })
    .select("id, valor, codigo_transacao, data_hora_pix, criado_em")
    .single();

  if (erroInsert || !pagamento) {
    await removerComprovanteStorage(parsed.data.comprovante_path).catch(
      () => undefined,
    );
    if (erroInsert?.code === "23505") {
      if (erroInsert.message?.includes("idx_pagamentos_inscricao_ativa_unica")) {
        return jsonErro(
          "Esta inscrição já possui um pagamento confirmado.",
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

  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ status_pagamento: "pago" })
    .eq("id", inscricaoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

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
      valor: Number(pagamento.valor),
    },
  });

  return jsonOk({ ok: true, pagamento }, 201);
}
