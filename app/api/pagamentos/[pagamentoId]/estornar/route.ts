import { estornarPagamentoSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoGrupo, jsonErro, jsonOk } from "@/src/server/guards";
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
      "id, valor, estornado, pix_conjunto_lote_id, inscricoes!inner(jogos!inner(grupo_id))",
    )
    .eq("id", pagamentoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!pag) return jsonErro("pagamento_nao_encontrado", 404);

  const insc = Array.isArray(pag.inscricoes) ? pag.inscricoes[0] : pag.inscricoes;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  const auth = await exigirPermissaoGrupo(jogo.grupo_id, "adm");
  if (!auth.ok) return auth.resposta;

  if (pag.estornado) {
    return jsonErro("Este pagamento já foi estornado.", 409, "ja_estornado");
  }

  const { error: erroUpdate } = await db
    .from("pagamentos")
    .update({
      estornado: true,
      motivo_estorno: parsed.data.motivo,
    })
    .eq("id", pagamentoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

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
    },
  });

  return jsonOk({ ok: true });
}
