import { estornarPagamentoSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/pagamentos/[pagamentoId]/estornar
 * PRD 7: Somente ADM ou superadmin registra o estorno no histórico (não transfere dinheiro).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ pagamentoId: string }> },
) {
  const { pagamentoId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = estornarPagamentoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: pag, error } = await db
    .from("pagamentos")
    .select(
      "id, inscricao_id, valor, estornado, pix_conjunto_lote_id, inscricoes!inner(id, jogo_id, membro_id, eh_convidado, convidado_por_membro_id, jogos!inner(id, grupo_id))",
    )
    .eq("id", pagamentoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!pag) return jsonErro("pagamento_nao_encontrado", 404);

  const insc = Array.isArray(pag.inscricoes) ? pag.inscricoes[0] : pag.inscricoes;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "fin.contestar_estornar");
  if (!auth.ok) return auth.resposta;

  if (pag.estornado) {
    return jsonErro("Este pagamento já foi estornado.", 409, "ja_estornado");
  }

  const membroDestinoCreditoId = insc.eh_convidado
    ? (insc.convidado_por_membro_id as string | null)
    : (insc.membro_id as string | null);

  if (parsed.data.gerar_credito && !membroDestinoCreditoId) {
    return jsonErro(
      "Não há membro vinculado a esta inscrição para receber o crédito.",
      400,
      "membro_sem_vinculo_credito",
    );
  }

  const { data: estornoAtualizado, error: erroUpdate } = await db
    .from("pagamentos")
    .update({
      estornado: true,
      motivo_estorno: parsed.data.motivo,
    })
    .eq("id", pagamentoId)
    .eq("estornado", false)
    .select("id")
    .maybeSingle();

  if (erroUpdate) return jsonErro("falha_banco", 500);
  if (!estornoAtualizado) {
    return jsonErro("Este pagamento já foi estornado.", 409, "ja_estornado");
  }

  let creditoGeradoId: string | null = null;
  if (parsed.data.gerar_credito && membroDestinoCreditoId) {
    const { data: creditoCriado, error: erroCredito } = await db
      .from("creditos_membros")
      .insert({
        grupo_id: jogo.grupo_id,
        membro_id: membroDestinoCreditoId,
        valor: Number(pag.valor),
        status: "disponivel",
        origem_jogo_id: jogo.id,
        origem_inscricao_id: insc.id,
        motivo: `Estorno com crédito: ${parsed.data.motivo}`,
        criado_por: auth.dados.usuario.id,
      })
      .select("id")
      .single();

    if (erroCredito) {
      return jsonErro(
        "Estorno salvo, mas não foi possível gerar o crédito do jogador.",
        500,
        "falha_credito",
      );
    }
    creditoGeradoId = creditoCriado?.id ?? null;
  }

  if (pag.pix_conjunto_lote_id) {
    const { count } = await db
      .from("pagamentos")
      .select("id", { count: "exact", head: true })
      .eq("pix_conjunto_lote_id", pag.pix_conjunto_lote_id)
      .eq("contestado", false)
      .eq("estornado", false);
    if ((count ?? 0) === 0) {
      await db
        .from("pagamentos_pix_lotes")
        .update({ ativo: false })
        .eq("id", pag.pix_conjunto_lote_id);
    }
  }

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "pagamento_estornado",
    entidade: "pagamentos",
    entidadeId: pagamentoId,
    antes: { estornado: false },
    depois: {
      estornado: true,
      valor: Number(pag.valor),
      motivo_estorno: parsed.data.motivo,
      gerou_credito: Boolean(creditoGeradoId),
      credito_id: creditoGeradoId,
      credito_membro_id: creditoGeradoId ? membroDestinoCreditoId : null,
    },
  });

  return jsonOk({
    ok: true,
    credito_gerado: Boolean(creditoGeradoId),
    credito_id: creditoGeradoId,
  });
}
