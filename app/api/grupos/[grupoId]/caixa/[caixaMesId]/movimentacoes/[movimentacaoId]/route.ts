import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * DELETE /api/grupos/[grupoId]/caixa/[caixaMesId]/movimentacoes/[movimentacaoId]
 * Remove uma movimentação de um mês aberto (somente ADM ou superadmin).
 */
export async function DELETE(
  _request: Request,
  context: {
    params: Promise<{
      grupoId: string;
      caixaMesId: string;
      movimentacaoId: string;
    }>;
  },
) {
  await connection();
  const { grupoId, caixaMesId, movimentacaoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "fin.caixa");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: caixaMes } = await db
    .from("caixa_meses")
    .select("id, status")
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!caixaMes) return jsonErro("Mês do caixa não encontrado.", 404);
  if (caixaMes.status !== "aberto") {
    return jsonErro(
      "Este mês está fechado. Reabra o mês antes de excluir movimentações.",
      409,
    );
  }

  const { data: mov } = await db
    .from("caixa_movimentacoes")
    .select("id, tipo, categoria, descricao, valor, data_movimentacao")
    .eq("id", movimentacaoId)
    .eq("caixa_mes_id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!mov) return jsonErro("Movimentação não encontrada.", 404);

  const { error } = await db
    .from("caixa_movimentacoes")
    .delete()
    .eq("id", movimentacaoId)
    .eq("grupo_id", grupoId);

  if (error) {
    return jsonErro("Não foi possível excluir a movimentação.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_movimentacao_excluida",
    entidade: "caixa_movimentacoes",
    entidadeId: movimentacaoId,
    antes: {
      caixa_mes_id: caixaMesId,
      tipo: mov.tipo,
      categoria: mov.categoria,
      descricao: mov.descricao,
      valor: Number(mov.valor),
      data_movimentacao: mov.data_movimentacao,
    },
  });

  return jsonOk({ ok: true });
}
