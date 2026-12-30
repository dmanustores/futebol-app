import { connection } from "next/server";
import { calcularSituacaoPlano } from "@/src/domain/planos";
import { getDb } from "@/src/server/db";
import { exigirSuperadmin, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/superadmin/assinaturas:
 * Lista todos os grupos com situação do plano, vencimento, membros ativos e pagamentos recentes.
 */
export async function GET() {
  await connection();
  const auth = await exigirSuperadmin();
  if (!auth.ok) return auth.resposta;

  const db = getDb();

  const [{ data: grupos, error: errGrupos }, { data: membros }, { data: pagamentos }] =
    await Promise.all([
      db
        .from("grupos")
        .select(
          "id, nome, plano, plano_status, trial_ate, plano_valido_ate, assinatura_aceite_em, assinatura_aceite_versao, criado_em",
        )
        .order("criado_em", { ascending: false }),
      db.from("membros").select("grupo_id, status").eq("status", "ativo"),
      db
        .from("assinaturas_pagamentos")
        .select(
          "id, grupo_id, usuario_id, plano, origem, status, valor, dias_concedidos, aceite_termos_em, versao_termo, aprovado_em, observacao, criado_em",
        )
        .order("criado_em", { ascending: false })
        .limit(80),
    ]);

  if (errGrupos) return jsonErro("falha_banco", 500);

  const ativosPorGrupo = new Map<string, number>();
  for (const m of membros ?? []) {
    ativosPorGrupo.set(m.grupo_id, (ativosPorGrupo.get(m.grupo_id) ?? 0) + 1);
  }

  const ultimoPagamentoPorGrupo = new Map<
    string,
    NonNullable<typeof pagamentos>[number]
  >();
  for (const p of pagamentos ?? []) {
    if (!ultimoPagamentoPorGrupo.has(p.grupo_id)) {
      ultimoPagamentoPorGrupo.set(p.grupo_id, p);
    }
  }

  const agora = new Date();
  const inicioMes = new Date(
    Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1),
  ).getTime();

  let receitaMes = 0;
  let pendentes = 0;
  for (const p of pagamentos ?? []) {
    if (p.status === "pending") pendentes += 1;
    if (p.status === "approved") {
      const refMs = new Date(p.aprovado_em ?? p.criado_em).getTime();
      if (refMs >= inicioMes) {
        receitaMes += Number(p.valor) || 0;
      }
    }
  }

  const gruposFormatados = (grupos ?? []).map((g) => {
    const situacao = calcularSituacaoPlano(g, agora);
    return {
      id: g.id,
      nome: g.nome,
      ativos: ativosPorGrupo.get(g.id) ?? 0,
      assinatura_aceite_em: g.assinatura_aceite_em,
      assinatura_aceite_versao: g.assinatura_aceite_versao,
      situacao,
      ultimoPagamento: ultimoPagamentoPorGrupo.get(g.id) ?? null,
    };
  });

  const resumo = {
    totalGrupos: gruposFormatados.length,
    cortesia: gruposFormatados.filter((g) => g.situacao.statusEfetivo === "cortesia").length,
    trial: gruposFormatados.filter((g) => g.situacao.statusEfetivo === "trial").length,
    ativos: gruposFormatados.filter((g) => g.situacao.statusEfetivo === "ativo").length,
    carencia: gruposFormatados.filter((g) => g.situacao.statusEfetivo === "carencia").length,
    bloqueados: gruposFormatados.filter((g) => g.situacao.statusEfetivo === "bloqueado").length,
    receitaMes: Number(receitaMes.toFixed(2)),
    pagamentosPendentes: pendentes,
  };

  return jsonOk({
    resumo,
    grupos: gruposFormatados,
    pagamentos: pagamentos ?? [],
  });
}
