import { z } from "zod";
import { ehMesmoDiaNoFuso } from "@/src/domain/tempo";
import { extrairConfigGrupo } from "@/src/schemas/grupos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";
import { criarAvisoENotificar } from "@/src/server/notificacoes";

const cancelarJogoSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, "Informe o motivo do cancelamento (ex.: Chuva).")
    .max(160, "Motivo muito longo (máximo 160 caracteres)."),
});

/**
 * POST /api/jogos/[jogoId]/cancelar
 * Somente ADM ou superadmin pode cancelar a partida do dia (ex.: chuva).
 * - Se `credito_cancelamento_ativo` estiver ativo no grupo:
 *   - Membros com Pix pago na rodada recebem crédito disponível para abater na próxima partida que jogarem.
 *   - Membros que entraram usando crédito anterior têm o crédito devolvido para 'disponivel'.
 * - Convidados com Pix pago NÃO geram crédito (têm o pagamento estornado automaticamente).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ jogoId: string }> },
) {
  const { jogoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("JSON inválido.", 400, "json_invalido");
  }

  const parsed = cancelarJogoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Motivo inválido.",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: jogo, error: erroJogo } = await db
    .from("jogos")
    .select("id, grupo_id, data_hora, valor, status, grupos!inner(nome, fuso, config)")
    .eq("id", jogoId)
    .maybeSingle();

  if (erroJogo) return jsonErro("falha_banco", 500);
  if (!jogo) return jsonErro("jogo_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "jogo.cancelar");
  if (!auth.ok) return auth.resposta;

  if (jogo.status === "agendado") {
    return jsonErro(
      "A lista ainda aguarda abertura e não pode ser cancelada.",
      409,
      "lista_nao_aberta",
    );
  }

  if (!["aberto", "fechado", "sorteado"].includes(jogo.status)) {
    return jsonErro(
      "Esta partida não pode mais ser cancelada.",
      409,
      "status_nao_cancelavel",
    );
  }

  const grupoRel = Array.isArray(jogo.grupos) ? jogo.grupos[0] : jogo.grupos;
  const fuso = grupoRel?.fuso || "America/Sao_Paulo";
  const agora = new Date();

  if (!ehMesmoDiaNoFuso(agora, new Date(jogo.data_hora), fuso)) {
    return jsonErro(
      "O cancelamento da partida só fica disponível no dia do jogo.",
      409,
      "fora_do_dia_do_jogo",
    );
  }

  const { count: totalInscritosAtivos, error: erroInscritos } = await db
    .from("inscricoes")
    .select("id", { count: "exact", head: true })
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa");

  if (erroInscritos) return jsonErro("falha_banco", 500);
  if ((totalInscritosAtivos ?? 0) === 0) {
    return jsonErro(
      "Não há membros inscritos na lista para cancelar a partida.",
      409,
      "lista_sem_inscritos",
    );
  }

  const agoraIso = agora.toISOString();
  const { data: jogoAtualizado, error: erroUpdate } = await db
    .from("jogos")
    .update({
      status: "cancelado",
      motivo_cancelamento: parsed.data.motivo,
      cancelado_em: agoraIso,
      cancelado_por: auth.dados.usuario.id,
    })
    .eq("id", jogoId)
    .in("status", ["aberto", "fechado", "sorteado"])
    .select("id, status")
    .maybeSingle();

  if (erroUpdate) return jsonErro("falha_banco", 500);
  if (!jogoAtualizado) {
    return jsonErro("Esta partida já foi cancelada ou encerrada.", 409);
  }

  const config = extrairConfigGrupo(grupoRel?.config);
  const gerarCredito = config.credito_cancelamento_ativo ?? true;

  const { data: inscricoesPagas } = await db
    .from("inscricoes")
    .select(
      "id, membro_id, eh_convidado, status_pagamento, tipo_cobranca_aplicada, credito_utilizado_id",
    )
    .eq("jogo_id", jogoId)
    .eq("situacao", "ativa")
    .eq("status_pagamento", "pago");

  const listaPagas = inscricoesPagas ?? [];
  const valorJogo = Number(jogo.valor);

  let creditosGerados = 0;
  let creditosDevolvidos = 0;
  let pagamentosEstornados = 0;

  // 1. Membros: devolve crédito utilizado nesta rodada ou gera novo crédito se pagou Pix (mensalistas nunca geram crédito)
  const membrosPagosPix = listaPagas.filter(
    (i) =>
      !i.eh_convidado &&
      i.membro_id &&
      !i.credito_utilizado_id &&
      i.tipo_cobranca_aplicada !== "mensalista",
  );
  const membrosPagosCredito = listaPagas.filter(
    (i) => !i.eh_convidado && i.credito_utilizado_id,
  );

  for (const insc of membrosPagosCredito) {
    if (!insc.credito_utilizado_id) continue;
    const { data: devolvido } = await db
      .from("creditos_membros")
      .update({
        status: "disponivel",
        utilizado_jogo_id: null,
        utilizado_inscricao_id: null,
        utilizado_em: null,
      })
      .eq("id", insc.credito_utilizado_id)
      .eq("status", "utilizado")
      .select("id")
      .maybeSingle();

    if (devolvido) creditosDevolvidos += 1;
  }

  if (gerarCredito && membrosPagosPix.length > 0 && valorJogo > 0) {
    const novosCreditos = membrosPagosPix.map((insc) => ({
      grupo_id: jogo.grupo_id,
      membro_id: insc.membro_id as string,
      valor: valorJogo,
      status: "disponivel",
      origem_jogo_id: jogoId,
      origem_inscricao_id: insc.id,
      motivo: `Partida cancelada: ${parsed.data.motivo}`,
      criado_por: auth.dados.usuario.id,
    }));

    const { data: inseridos } = await db
      .from("creditos_membros")
      .insert(novosCreditos)
      .select("id");

    creditosGerados = inseridos?.length ?? 0;
  }

  // 2. Convidados pagos (e membros pagos Pix caso crédito esteja desativado): estorno normal
  const inscricoesParaEstornar = [
    ...listaPagas.filter((i) => i.eh_convidado),
    ...(gerarCredito ? [] : membrosPagosPix),
  ];

  if (inscricoesParaEstornar.length > 0) {
    const idsEstornar = inscricoesParaEstornar.map((i) => i.id);
    const { data: estornados } = await db
      .from("pagamentos")
      .update({
        estornado: true,
        motivo_estorno: `Partida cancelada: ${parsed.data.motivo}`,
      })
      .in("inscricao_id", idsEstornar)
      .eq("estornado", false)
      .eq("contestado", false)
      .select("id");

    pagamentosEstornados = estornados?.length ?? 0;
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "partida_cancelada",
    entidade: "jogos",
    entidadeId: jogoId,
    antes: { status: jogo.status },
    depois: {
      status: "cancelado",
      motivo: parsed.data.motivo,
      gerar_credito: gerarCredito,
      creditos_gerados: creditosGerados,
      creditos_devolvidos: creditosDevolvidos,
      pagamentos_estornados: pagamentosEstornados,
    },
  });

  const textoAviso = gerarCredito
    ? `⚠️ A partida foi cancelada (${parsed.data.motivo}). Membros com Pix pago receberam crédito automático para abater na próxima partida que jogarem.`
    : `⚠️ A partida foi cancelada (${parsed.data.motivo}). Pagamentos Pix realizados serão estornados pela organização.`;

  await criarAvisoENotificar({
    grupoId: jogo.grupo_id,
    tipo: "partida_cancelada",
    tituloPush: "Partida cancelada",
    texto: textoAviso,
    urlPush: `/lista?grupoId=${jogo.grupo_id}`,
  });

  return jsonOk({
    ok: true,
    creditosGerados,
    creditosDevolvidos,
    pagamentosEstornados,
  });
}
