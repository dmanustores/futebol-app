import { calcularRodadaAtual } from "@/src/domain/cronograma";
import { podeJogadorCancelar } from "@/src/domain/inscricao";
import { obterMembroDestinoCredito } from "@/src/domain/pagamento";
import { calcularLimitesListaGrupo } from "@/src/schemas/grupos";
import { executarEmBackground } from "@/src/server/background";
import { concederCreditoEstornoInscricao } from "@/src/server/creditos";
import { getDb } from "@/src/server/db";
import {
  construirContextoPermissaoGrupo,
  exigirPermissaoGrupo,
  jsonErro,
  jsonOk,
  obterPermissoesDoGrupo,
} from "@/src/server/guards";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { registrarLog } from "@/src/server/logs";
import {
  executarPromocoesERemocoesJogo,
  reabrirListaSeHouverVaga,
} from "@/src/server/promocao";
import { compactarOrdensAtivasJogo } from "@/src/server/recalcular-lista";
import { marcarSorteioDesatualizadoSeConfirmado } from "@/src/server/sorteio";

/**
 * DELETE /api/jogos/[jogoId]/inscricoes/[inscricaoId]
 * - ADM ou superadmin pode remover qualquer inscrição ativa.
 * - O membro que convidou pode cancelar seu próprio convidado antes do prazo padrão.
 * Dispara promoção de suplente automaticamente se ainda estiver dentro do horário.
 */
export async function DELETE(
  request: Request,
  context: { params: Promise<{ jogoId: string; inscricaoId: string }> },
) {
  try {
    const { jogoId, inscricaoId } = await context.params;
  const db = getDb();

  let estornarPagamento = false;
  let gerarCredito = false;
  let motivoEstorno = "";
  try {
    const texto = await request.text();
    if (texto.trim()) {
      const body = JSON.parse(texto) as {
        estornarPagamento?: unknown;
        gerarCredito?: unknown;
        motivoEstorno?: unknown;
      };
      estornarPagamento = body.estornarPagamento === true;
      gerarCredito = body.gerarCredito === true;
      motivoEstorno =
        typeof body.motivoEstorno === "string" ? body.motivoEstorno.trim() : "";
    }
  } catch {
    // Corpo opcional; ignora se vazio ou inválido
  }

  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, valor, status, grupos!inner(fuso, config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const [auth, permissoesGrupo] = await Promise.all([
    exigirPermissaoGrupo(jogo.grupo_id, "membro"),
    obterPermissoesDoGrupo(jogo.grupo_id),
  ]);
  if (!auth.ok) return auth.resposta;

  const ctxPerm = construirContextoPermissaoGrupo(
    auth.dados.usuario,
    auth.dados.membro,
    permissoesGrupo,
  );

  const { data: inscricao, error: erroBusca } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, convidado_nome, convidado_por_membro_id, tipo, ordem, situacao, status_pagamento, credito_utilizado_id",
    )
    .eq("id", inscricaoId)
    .eq("jogo_id", jogoId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!inscricao || inscricao.situacao !== "ativa") {
    return jsonErro(
      "Inscrição ativa não encontrada.",
      404,
      "inscricao_nao_encontrada",
    );
  }

  const ehAdm = temPermissaoGestao(ctxPerm, "lista.inscritos");
  const podeEstornar = temPermissaoGestao(ctxPerm, "fin.contestar_estornar");
  const ehMeuConvidado =
    Boolean(inscricao.eh_convidado) &&
    Boolean(auth.dados.membro?.id) &&
    inscricao.convidado_por_membro_id === auth.dados.membro?.id;

  if (!ehAdm && !ehMeuConvidado) {
    return jsonErro("sem_permissao", 403);
  }

  if (!ehAdm && ehMeuConvidado) {
    const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
    const fuso = grupoRel?.fuso || "America/Sao_Paulo";
    const rodada = calcularRodadaAtual(
      new Date(jogo.data_hora),
      grupoRel?.config,
      fuso,
    );
    if (!podeJogadorCancelar(new Date(), rodada.dataHoraPrazoPagamento)) {
      return jsonErro(
        "Prazo de cancelamento encerrado. Solicite ao ADM.",
        409,
        "prazo_cancelamento_encerrado",
      );
    }
  }

  // Verifica se há pagamento Pix ativo (não estornado e não contestado) para exigir estorno antes da remoção
  const { data: pagamentosAtivos, error: erroPag } = await db
    .from("pagamentos")
    .select("id, valor")
    .eq("inscricao_id", inscricaoId)
    .eq("estornado", false)
    .eq("contestado", false);

  if (erroPag) return jsonErro("falha_banco", 500);

  const temPixPago =
    !inscricao.credito_utilizado_id &&
    ((pagamentosAtivos && pagamentosAtivos.length > 0) ||
      inscricao.status_pagamento === "pago");

  let creditoGeradoId: string | null = null;
  if (temPixPago) {
    if (!ehAdm || !podeEstornar) {
      return jsonErro(
        "Esta inscrição já possui Pix pago. Solicite a quem possui permissão de estorno no Financeiro.",
        409,
        "estorno_obrigatorio",
      );
    }
    if (!estornarPagamento) {
      return jsonErro(
        "Este jogador já possui Pix pago. Confirme o estorno no financeiro antes de remover da lista.",
        409,
        "estorno_obrigatorio",
      );
    }

    const membroDestinoCreditoId = obterMembroDestinoCredito(inscricao);
    if (gerarCredito && !membroDestinoCreditoId) {
      return jsonErro(
        "Não há membro vinculado a esta inscrição para receber o crédito.",
        400,
        "membro_sem_vinculo_credito",
      );
    }

    const motivoFinal = motivoEstorno || "Remoção da lista pelo ADM";
    if (pagamentosAtivos && pagamentosAtivos.length > 0) {
      const idsPag = pagamentosAtivos.map((p) => p.id);
      const { error: erroEstorno } = await db
        .from("pagamentos")
        .update({
          estornado: true,
          motivo_estorno: motivoFinal,
        })
        .in("id", idsPag)
        .eq("estornado", false);

      if (erroEstorno) return jsonErro("falha_banco", 500);
    }

    if (gerarCredito && membroDestinoCreditoId) {
      const valorCredito =
        pagamentosAtivos && pagamentosAtivos.length > 0
          ? pagamentosAtivos.reduce((acc, p) => acc + Number(p.valor), 0)
          : Number(jogo.valor ?? 0);
      const resCredito = await concederCreditoEstornoInscricao({
        grupoId: jogo.grupo_id,
        membroId: membroDestinoCreditoId,
        jogoId: jogo.id,
        inscricaoId: inscricao.id,
        valor: valorCredito,
        motivo: motivoFinal,
        criadoPorUsuarioId: auth.dados.usuario.id,
      });

      if (!resCredito.ok && resCredito.motivo !== "ja_existente") {
        return jsonErro(
          "Pagamento estornado, mas não foi possível gerar o crédito do jogador.",
          500,
          "falha_credito",
        );
      }
      if (resCredito.ok) {
        creditoGeradoId = resCredito.creditoId;
      }
    }

    if (pagamentosAtivos && pagamentosAtivos.length > 0) {
      await executarEmBackground("ESTORNO_REMOCAO_INSCRICAO", async () => {
        await Promise.all(
          pagamentosAtivos.map((pag) =>
            registrarLog({
              grupoId: jogo.grupo_id,
              usuarioId: auth.dados.usuario.id,
              acao: "pagamento_estornado",
              entidade: "pagamentos",
              entidadeId: pag.id,
              antes: { estornado: false },
              depois: {
                estornado: true,
                valor: Number(pag.valor),
                motivo_estorno: motivoFinal,
                gerou_credito: Boolean(creditoGeradoId),
                credito_id: creditoGeradoId,
                credito_membro_id: creditoGeradoId
                  ? membroDestinoCreditoId
                  : null,
              },
            }),
          ),
        );
      });
    }
  }

  const novaSituacao = ehAdm ? "removida_adm" : "cancelada";
  const { error: erroUpdate } = await db
    .from("inscricoes")
    .update({ situacao: novaSituacao })
    .eq("id", inscricaoId)
    .eq("situacao", "ativa");

  if (erroUpdate) return jsonErro("falha_banco", 500);

  let creditoDevolvido = false;
  if (inscricao.credito_utilizado_id) {
    const { data: devolvido } = await db
      .from("creditos_membros")
      .update({
        status: "disponivel",
        utilizado_jogo_id: null,
        utilizado_inscricao_id: null,
        utilizado_em: null,
      })
      .eq("id", inscricao.credito_utilizado_id)
      .eq("status", "utilizado")
      .select("id")
      .maybeSingle();
    creditoDevolvido = Boolean(devolvido);
  }

  await executarEmBackground("REMOCAO_INSCRICAO_LOG", async () => {
    await registrarLog({
      grupoId: jogo.grupo_id,
      usuarioId: auth.dados.usuario.id,
      acao: ehAdm ? "inscricao_removida_adm" : "convidado_cancelado",
      entidade: "inscricoes",
      entidadeId: inscricaoId,
      antes: {
        situacao: "ativa",
        tipo: inscricao.tipo,
        membro_id: inscricao.membro_id,
        eh_convidado: inscricao.eh_convidado,
        convidado_nome: inscricao.convidado_nome,
      },
      depois: {
        situacao: novaSituacao,
        estornado: temPixPago,
      },
    });
  });

  const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  let promovidos = 0;
  if (inscricao.tipo === "titular") {
    const [resumo] = await Promise.all([
      executarPromocoesERemocoesJogo(jogoId, new Date(), {
        jogo: {
          id: jogo.id,
          grupo_id: jogo.grupo_id,
          data_hora: jogo.data_hora,
          status: jogo.status,
        },
        grupo: {
          fuso: grupoRel?.fuso ?? null,
          config: grupoRel?.config ?? null,
        },
      }),
      marcarSorteioDesatualizadoSeConfirmado(
        jogoId,
        jogo.grupo_id,
        auth.dados.usuario.id,
      ),
    ]);
    promovidos = resumo.promovidos;
  } else if (jogo.status === "fechado") {
    const limites = calcularLimitesListaGrupo(grupoRel?.config);
    await reabrirListaSeHouverVaga(jogoId, limites.vagasTotais);
  }

  await compactarOrdensAtivasJogo(jogoId);

  return jsonOk({
    ok: true,
    promovidos,
    estornado: temPixPago,
    creditoDevolvido,
    creditoGerado: Boolean(creditoGeradoId),
    creditoId: creditoGeradoId,
  });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
