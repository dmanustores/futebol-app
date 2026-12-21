import { after } from "next/server";
import { PIX_MENSAGENS, tomDoPlano } from "@/src/domain/mensagens-catalogo";
import { validarAssinaturaArquivoComprovante } from "@/src/domain/pix";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import {
  MAX_BYTES_COMPROVANTE,
  TIPOS_COMPROVANTE_ACEITOS,
} from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { extrairIpRequisicao } from "@/src/server/auth/ip-rate-limit";
import { verificarMultiplosRateLimits } from "@/src/server/auth/rate-limit-persistente";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { agendarRegistroFalhaPagamentoPix } from "@/src/server/radar-erros";
import {
  analisarComprovanteAutomatico,
  avaliarAnaliseComprovante,
  gerarTokenValidacaoComprovante,
  montarAlertaAdmComprovante,
} from "@/src/server/validar-comprovante-ia";

/**
 * POST /api/inscricoes/[inscricaoId]/comprovante/analisar
 * Recebe o arquivo (multipart/form-data) assim que o jogador seleciona o comprovante,
 * valida assinatura real + conteúdo via IA e devolve os dados extraídos (E2EID, data/hora, valor)
 * para preenchimento automático do formulário.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ inscricaoId: string }> },
) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const { inscricaoId } = await context.params;
  const rota = `/api/inscricoes/${inscricaoId}/comprovante/analisar`;

  const responderErroPix = (
    mensagem: string,
    statusHttp: number,
    codigo: string,
    extra?: {
      grupoId?: string | null;
      jogador?: string | null;
      registrarNoRadar?: boolean;
      detalhes?: Record<string, string | number | boolean | null | undefined>;
    },
  ) => {
    if (extra?.registrarNoRadar) {
      agendarRegistroFalhaPagamentoPix({
        etapa: "analisar",
        statusHttp,
        codigo,
        mensagem,
        rota,
        usuarioId: auth.dados.id,
        grupoId: extra?.grupoId ?? null,
        inscricaoId,
        jogador: extra?.jogador ?? auth.dados.nome,
        detalhes: extra?.detalhes,
      });
    }
    if (extra?.grupoId) {
      const gId = extra.grupoId;
      after(async () => {
        await registrarLog({
          grupoId: gId,
          usuarioId: auth.dados.id,
          acao: "pix_analise_erro",
          entidade: "pagamentos_pix_fluxo",
          entidadeId: inscricaoId,
          depois: {
            jogador: extra?.jogador ?? auth.dados.nome,
            codigo,
            mensagem,
            ...(extra?.detalhes ?? {}),
          },
        });
      });
    }
    return jsonErro(mensagem, statusHttp, codigo);
  };

  const ip = extrairIpRequisicao(request);
  const rl = await verificarMultiplosRateLimits([
    {
      chave: `ia-pix:user:${auth.dados.id}`,
      maxRequisicoes: 12,
      janelaMs: 10 * 60 * 1000,
    },
    {
      chave: `ia-pix:ip:${ip}`,
      maxRequisicoes: 20,
      janelaMs: 10 * 60 * 1000,
    },
  ]);
  if (!rl.permitido) {
    return responderErroPix(
      "Muitas análises de comprovante seguidas. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return responderErroPix(
      "Envie o arquivo do comprovante via formulário.",
      400,
      "form_invalido",
    );
  }

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) {
    return responderErroPix(
      "Arquivo do comprovante ausente.",
      400,
      "arquivo_ausente",
    );
  }

  const qtdRaw = formData.get("quantidade_vagas");
  const qtdParsed =
    typeof qtdRaw === "string" ? Number.parseInt(qtdRaw, 10) : 1;
  const quantidadeVagas =
    Number.isFinite(qtdParsed) && qtdParsed >= 1 && qtdParsed <= 21
      ? qtdParsed
      : 1;

  const contentType = arquivo.type as (typeof TIPOS_COMPROVANTE_ACEITOS)[number];
  if (!TIPOS_COMPROVANTE_ACEITOS.includes(contentType)) {
    return responderErroPix(
      "Formato não aceito. Envie JPG, PNG ou PDF.",
      400,
      "formato_invalido",
      {
        detalhes: {
          "Tipo recebido": arquivo.type || "(vazio)",
          "Nome arquivo": arquivo.name,
          "Tamanho bytes": arquivo.size,
        },
      },
    );
  }

  if (arquivo.size <= 0 || arquivo.size > MAX_BYTES_COMPROVANTE) {
    return responderErroPix(
      "O arquivo deve ter no máximo 2 MB.",
      400,
      "arquivo_muito_grande",
      {
        detalhes: {
          "Tipo recebido": contentType,
          "Tamanho bytes": arquivo.size,
        },
      },
    );
  }

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!validarAssinaturaArquivoComprovante(bytes, contentType)) {
    return responderErroPix(
      "O arquivo está corrompido ou não corresponde a um JPG, PNG ou PDF válido.",
      422,
      "arquivo_invalido",
      {
        registrarNoRadar: true,
        detalhes: {
          "Tipo declarado": contentType,
          "Tamanho bytes": arquivo.size,
        },
      },
    );
  }

  const db = getDb();
  const { data: insc, error } = await db
    .from("inscricoes")
    .select(
      "id, jogo_id, tipo, situacao, eh_convidado, convidado_nome, forma_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), jogos!inner(id, valor, status, grupos!inner(config))",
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

  if (!membro || membro.usuario_id !== auth.dados.id) {
    return jsonErro("sem_permissao", 403);
  }

  if (!["aberto", "fechado", "sorteado"].includes(jogo.status)) {
    return responderErroPix(
      "Este jogo não está aceitando envio de comprovantes.",
      409,
      "jogo_nao_aceita_comprovante",
      {
        grupoId: membro.grupo_id,
        jogador: apelidoJogador ?? nomeJogador,
        detalhes: { "Status jogo": jogo.status },
      },
    );
  }

  if (insc.tipo !== "titular") {
    return responderErroPix(
      "Apenas jogadores na lista de titulares podem enviar comprovante Pix. Suplentes só pagam caso sejam promovidos para a lista titular.",
      409,
      "suplente_nao_paga",
      {
        grupoId: membro.grupo_id,
        jogador: apelidoJogador ?? nomeJogador,
        detalhes: { "Tipo inscrição": insc.tipo },
      },
    );
  }

  if (insc.forma_pagamento !== "pix") {
    return responderErroPix(
      "Sua inscrição não está marcada como Pix.",
      409,
      "forma_nao_pix",
      {
        grupoId: membro.grupo_id,
        jogador: apelidoJogador ?? nomeJogador,
        detalhes: { "Forma atual": insc.forma_pagamento },
      },
    );
  }

  const configGrupo = extrairConfigGrupo(grupoRel?.config);
  const tom = tomDoPlano(configGrupo.plano ?? "pro");
  const valorEsperado = Number((Number(jogo.valor) * quantidadeVagas).toFixed(2));

  try {
    const analise = await analisarComprovanteAutomatico(
      bytes,
      contentType,
      valorEsperado,
      tom,
    );
    const avaliacao = avaliarAnaliseComprovante({
      analise,
      valorEsperado,
      chavePixGrupo: configGrupo.chave_pix,
      tom,
    });

    if (!avaliacao.valido) {
      return responderErroPix(
        avaliacao.erro ?? PIX_MENSAGENS.naoEhComprovanteFallback(tom),
        422,
        "comprovante_invalido",
        {
          grupoId: membro.grupo_id,
          jogador: apelidoJogador ?? nomeJogador,
          detalhes: {
            Provedor: analise.provedor,
            "Tipo arquivo": contentType,
            "Tamanho bytes": arquivo.size,
            "Valor esperado": valorEsperado,
            "Valor lido": analise.valor,
            "É Pix": analise.eh_comprovante_pix,
            "Status lido": analise.status,
            "E2EID lido": analise.codigo_transacao,
            "Destinatário lido": analise.destinatario_nome,
            "Pagador lido": analise.pagador_nome,
            "Chave lida": analise.destinatario_chave,
            "Motivo análise": analise.motivo_rejeicao,
          },
        },
      );
    }

    const alertaAdm = montarAlertaAdmComprovante({
      pagadorComprovante: analise.pagador_nome,
      nomeJogador,
      apelidoJogador,
      valorComprovante: analise.valor,
      valorEsperado,
      codigoValidoE2e: analise.codigo_valido_e2e,
    });

    const tokenValidacao = gerarTokenValidacaoComprovante({
      inscricaoId,
      bytes,
      codigo_transacao: analise.codigo_transacao,
      codigo_valido_e2e: analise.codigo_valido_e2e,
      pagador_nome: analise.pagador_nome,
      alerta_adm: alertaAdm,
      valor_comprovante: analise.valor,
    });

    after(async () => {
      await registrarLog({
        grupoId: membro.grupo_id,
        usuarioId: auth.dados.id,
        acao: "pix_analise_ok",
        entidade: "pagamentos_pix_fluxo",
        entidadeId: inscricaoId,
        depois: {
          jogador: apelidoJogador ?? nomeJogador ?? auth.dados.nome,
          provedor: analise.provedor,
          valor_lido: analise.valor,
          codigo_valido_e2e: analise.codigo_valido_e2e,
          quantidade_vagas: quantidadeVagas,
          status: "aguardando_confirmar",
        },
      });
    });

    return jsonOk({
      ok: true,
      ia_ativa: true,
      provedor: analise.provedor,
      token_validacao: tokenValidacao,
      aviso: avaliacao.aviso ?? null,
      analise: {
        codigo_transacao: analise.codigo_transacao,
        codigo_valido_e2e: analise.codigo_valido_e2e,
        data_hora_iso: analise.data_hora_iso,
        valor: analise.valor,
        destinatario_nome: analise.destinatario_nome,
      },
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Não foi possível analisar o comprovante.";
    return responderErroPix(msg, 503, "falha_validacao", {
      registrarNoRadar: true,
      grupoId: membro.grupo_id,
      jogador: apelidoJogador ?? nomeJogador,
      detalhes: {
        "Tipo arquivo": contentType,
        "Tamanho bytes": arquivo.size,
        "Valor esperado": valorEsperado,
      },
    });
  }
}
