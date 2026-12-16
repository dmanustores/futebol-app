import { connection } from "next/server";
import { fecharCaixaMesSchema } from "@/src/schemas/caixa";
import { calcularResumoVivoCaixaMes, type CaixaMesRow } from "@/src/server/caixa";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/grupos/[grupoId]/caixa/[caixaMesId]/fechar
 * Fecha o mês no caixa e grava o snapshot dos totais (somente ADM ou superadmin).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ grupoId: string; caixaMesId: string }> },
) {
  await connection();
  const { grupoId, caixaMesId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "fin.caixa");
  if (!auth.ok) return auth.resposta;

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = fecharCaixaMesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos para fechar o mês.",
      400,
    );
  }

  const db = getDb();
  const [{ data: grupo }, { data: caixaRow }] = await Promise.all([
    db.from("grupos").select("fuso").eq("id", grupoId).maybeSingle(),
    db
      .from("caixa_meses")
      .select(
        "id, grupo_id, ano, mes, status, saldo_inicial, saldo_final, total_pix_fechamento, total_entradas_manuais_fechamento, total_saidas_fechamento, observacao_abertura, observacao_fechamento, aberto_em, fechado_em",
      )
      .eq("id", caixaMesId)
      .eq("grupo_id", grupoId)
      .maybeSingle(),
  ]);

  if (!caixaRow) return jsonErro("Mês do caixa não encontrado.", 404);
  if (caixaRow.status === "fechado") {
    return jsonErro("Este mês já está fechado.", 409);
  }

  const fuso = grupo?.fuso || "America/Sao_Paulo";
  const caixaTipado: CaixaMesRow = {
    ...caixaRow,
    status: "aberto",
    saldo_inicial: Number(caixaRow.saldo_inicial),
    saldo_final: null,
    total_pix_fechamento: null,
    total_entradas_manuais_fechamento: null,
    total_saidas_fechamento: null,
  };

  const { resumo } = await calcularResumoVivoCaixaMes(caixaTipado, fuso);
  const agoraIso = new Date().toISOString();

  const { data: atualizado, error } = await db
    .from("caixa_meses")
    .update({
      status: "fechado",
      saldo_final: resumo.saldoAtual,
      total_pix_fechamento: resumo.totalPixMes,
      total_entradas_manuais_fechamento: resumo.totalEntradasManuais,
      total_saidas_fechamento: resumo.totalSaidas,
      observacao_fechamento: parsed.data.observacao_fechamento?.trim() || null,
      fechado_por: auth.dados.usuario.id,
      fechado_em: agoraIso,
    })
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .select("id, ano, mes, status, saldo_final, fechado_em")
    .single();

  if (error || !atualizado) {
    return jsonErro("Não foi possível fechar o mês.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_mes_fechado",
    entidade: "caixa_meses",
    entidadeId: caixaMesId,
    antes: { status: "aberto" },
    depois: {
      status: "fechado",
      saldo_final: resumo.saldoAtual,
      total_pix: resumo.totalPixMes,
      total_entradas_manuais: resumo.totalEntradasManuais,
      total_saidas: resumo.totalSaidas,
    },
  });

  return jsonOk({ caixaMes: atualizado, resumo });
}
