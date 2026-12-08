import { PIX_MENSAGENS, tomDoPlano } from "@/src/domain/mensagens-catalogo";
import { validarAssinaturaArquivoComprovante } from "@/src/domain/pix";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import {
  MAX_BYTES_COMPROVANTE,
  TIPOS_COMPROVANTE_ACEITOS,
} from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import {
  extrairIpRequisicao,
  verificarRateLimitMemoria,
} from "@/src/server/auth/ip-rate-limit";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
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

  const ip = extrairIpRequisicao(request);
  const rl = verificarRateLimitMemoria({
    chave: `analisar-pix:${auth.dados.id}:${ip}`,
    maxRequisicoes: 15,
    janelaMs: 10 * 60 * 1000,
  });
  if (!rl.permitido) {
    return jsonErro(
      "Muitas análises de comprovante seguidas. Aguarde alguns minutos.",
      429,
      "muitas_tentativas",
    );
  }

  const { inscricaoId } = await context.params;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonErro("Envie o arquivo do comprovante via formulário.", 400);
  }

  const arquivo = formData.get("arquivo");
  if (!(arquivo instanceof File)) {
    return jsonErro("Arquivo do comprovante ausente.", 400);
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
    return jsonErro("Formato não aceito. Envie JPG, PNG ou PDF.", 400);
  }

  if (arquivo.size <= 0 || arquivo.size > MAX_BYTES_COMPROVANTE) {
    return jsonErro("O arquivo deve ter no máximo 2 MB.", 400);
  }

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (!validarAssinaturaArquivoComprovante(bytes, contentType)) {
    return jsonErro(
      "O arquivo está corrompido ou não corresponde a um JPG, PNG ou PDF válido.",
      422,
      "arquivo_invalido",
    );
  }

  const db = getDb();
  const { data: insc, error } = await db
    .from("inscricoes")
    .select(
      "id, jogo_id, situacao, eh_convidado, convidado_nome, forma_pagamento, membro:membros!inscricoes_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), convidado_por:membros!inscricoes_convidado_por_membro_id_fkey(usuario_id, grupo_id, apelido, usuarios(nome)), jogos!inner(id, valor, grupos!inner(config))",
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

  if (insc.forma_pagamento !== "pix") {
    return jsonErro(
      "Sua inscrição não está marcada como Pix.",
      409,
      "forma_nao_pix",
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
      return jsonErro(
        avaliacao.erro ?? PIX_MENSAGENS.naoEhComprovanteFallback(tom),
        422,
        "comprovante_invalido",
      );
    }

    const alertaAdm = montarAlertaAdmComprovante({
      pagadorComprovante: analise.pagador_nome,
      nomeJogador,
      apelidoJogador,
      valorComprovante: analise.valor,
      valorEsperado,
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
    return jsonErro(
      err instanceof Error
        ? err.message
        : "Não foi possível analisar o comprovante.",
      503,
      "falha_validacao",
    );
  }
}
