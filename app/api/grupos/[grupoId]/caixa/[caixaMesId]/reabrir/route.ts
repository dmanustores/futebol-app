import { connection } from "next/server";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/grupos/[grupoId]/caixa/[caixaMesId]/reabrir
 * Reabre um mês fechado para ajustes (somente ADM ou superadmin).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ grupoId: string; caixaMesId: string }> },
) {
  await connection();
  const { grupoId, caixaMesId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "fin.caixa");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: caixaRow } = await db
    .from("caixa_meses")
    .select("id, status, saldo_final")
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!caixaRow) return jsonErro("Mês do caixa não encontrado.", 404);
  if (caixaRow.status === "aberto") {
    return jsonErro("Este mês já está aberto.", 409);
  }

  const { data: atualizado, error } = await db
    .from("caixa_meses")
    .update({
      status: "aberto",
      saldo_final: null,
      total_pix_fechamento: null,
      total_entradas_manuais_fechamento: null,
      total_saidas_fechamento: null,
      fechado_por: null,
      fechado_em: null,
    })
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .select("id, ano, mes, status")
    .single();

  if (error || !atualizado) {
    return jsonErro("Não foi possível reabrir o mês.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_mes_reaberto",
    entidade: "caixa_meses",
    entidadeId: caixaMesId,
    antes: {
      status: "fechado",
      saldo_final:
        caixaRow.saldo_final !== null ? Number(caixaRow.saldo_final) : null,
    },
    depois: { status: "aberto" },
  });

  return jsonOk({ caixaMes: atualizado });
}
