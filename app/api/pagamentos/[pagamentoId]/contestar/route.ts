import { contestarPagamentoSchema } from "@/src/schemas/pagamentos";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/pagamentos/[pagamentoId]/contestar
 * Somente ADM ou superadmin.
 * Regra definida: fica como `contestado`, bloqueia sorteio até novo comprovante,
 * e NÃO é removido automaticamente às 16:00.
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

  const parsed = contestarPagamentoSchema.safeParse(body);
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
      "id, inscricao_id, contestado, pix_conjunto_lote_id, inscricoes!inner(id, status_pagamento, jogos!inner(grupo_id))",
    )
    .eq("id", pagamentoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!pag) return jsonErro("pagamento_nao_encontrado", 404);

  const insc = Array.isArray(pag.inscricoes) ? pag.inscricoes[0] : pag.inscricoes;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "fin.contestar_estornar");
  if (!auth.ok) return auth.resposta;

  const { error: erroPag } = await db
    .from("pagamentos")
    .update({
      contestado: true,
      motivo_contestacao: parsed.data.motivo,
    })
    .eq("id", pagamentoId);

  if (erroPag) return jsonErro("falha_banco", 500);

  const { error: erroInsc } = await db
    .from("inscricoes")
    .update({ status_pagamento: "contestado" })
    .eq("id", pag.inscricao_id);

  if (erroInsc) return jsonErro("falha_banco", 500);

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
    acao: "pagamento_contestado",
    entidade: "pagamentos",
    entidadeId: pagamentoId,
    antes: { contestado: pag.contestado, status_pagamento: insc.status_pagamento },
    depois: {
      contestado: true,
      motivo: parsed.data.motivo,
      status_pagamento: "contestado",
    },
  });

  return jsonOk({ ok: true });
}
