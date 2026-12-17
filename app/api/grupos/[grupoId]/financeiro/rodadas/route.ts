import { connection } from "next/server";
import { calcularRodadaAtual } from "@/src/domain/cronograma";
import {
  DIAS_RETENCAO_RODADAS_FINANCEIRO,
  LIMITE_RODADAS_ANTERIORES_FINANCEIRO,
  selecionarRodadasAnterioresFinanceiro,
  STATUS_RODADAS_ANTERIORES_FINANCEIRO,
} from "@/src/domain/pagamento";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";

/**
 * GET /api/grupos/[grupoId]/financeiro/rodadas
 * Somente Fiscal, ADM ou superadmin (permissão tela.financeiro).
 * Lista até 12 jogos dos últimos 90 dias (fechado, sorteado, encerrado),
 * excluindo o jogo da rodada atual.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ grupoId: string }> },
) {
  await connection();
  const { grupoId } = await context.params;

  const auth = await exigirPermissaoAcao(grupoId, "tela.financeiro");
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const agora = new Date();
  const limiteAntigoIso = new Date(
    agora.getTime() - DIAS_RETENCAO_RODADAS_FINANCEIRO * 24 * 60 * 60 * 1000,
  ).toISOString();

  const [grupoRes, jogosRes] = await Promise.all([
    db
      .from("grupos")
      .select("id, fuso, config")
      .eq("id", grupoId)
      .maybeSingle(),
    db
      .from("jogos")
      .select("id, data_hora, valor, status")
      .eq("grupo_id", grupoId)
      .in("status", [...STATUS_RODADAS_ANTERIORES_FINANCEIRO])
      .gte("data_hora", limiteAntigoIso)
      .order("data_hora", { ascending: false })
      .limit(LIMITE_RODADAS_ANTERIORES_FINANCEIRO + 4),
  ]);

  if (grupoRes.error || jogosRes.error) {
    return jsonErro("falha_banco", 500);
  }
  if (!grupoRes.data) {
    return jsonErro("grupo_nao_encontrado", 404);
  }

  const fuso = grupoRes.data.fuso || "America/Sao_Paulo";
  const rodadaAtual = calcularRodadaAtual(agora, grupoRes.data.config, fuso);

  const rodadas = selecionarRodadasAnterioresFinanceiro(jogosRes.data ?? [], {
    agora,
    dataHoraJogoAtualIso: rodadaAtual.dataHoraJogo.toISOString(),
    limite: LIMITE_RODADAS_ANTERIORES_FINANCEIRO,
  });

  return jsonOk({ rodadas });
}
