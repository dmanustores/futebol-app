import { connection } from "next/server";
import { temPermissaoGestao } from "@/src/domain/permissoes";
import { ehModoJogadorSimulado } from "@/src/server/auth/sessao";
import { getDb } from "@/src/server/db";
import {
  exigirPermissaoAlgumaAcao,
  jsonErro,
  jsonOk,
} from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * DELETE /api/grupos/[grupoId]/caixa/[caixaMesId]
 * Exclui a abertura de um mês aberto sem movimentações manuais vinculadas.
 * Permitido para quem tem `fin.caixa_excluir` ou para quem realizou a abertura (`aberto_por`) com `fin.caixa`.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ grupoId: string; caixaMesId: string }> },
) {
  await connection();
  const { grupoId, caixaMesId } = await context.params;

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "fin.caixa",
    "fin.caixa_excluir",
  ]);
  if (!auth.ok) return auth.resposta;

  const db = getDb();
  const { data: caixaMes } = await db
    .from("caixa_meses")
    .select(
      "id, ano, mes, status, saldo_inicial, observacao_abertura, aberto_por, aberto_em",
    )
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!caixaMes) return jsonErro("Mês do caixa não encontrado.", 404);
  if (caixaMes.status !== "aberto") {
    return jsonErro(
      "Este mês está fechado. Reabra o mês antes de excluir a abertura.",
      409,
    );
  }

  const ctxPerm = {
    isSuperadmin: auth.dados.usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(auth.dados.usuario),
    papelAdm: Boolean(auth.dados.membro?.papel_adm),
    papelFiscal: Boolean(auth.dados.membro?.papel_fiscal),
    permissoes: auth.dados.permissoes,
  };
  const podeExcluirQualquer = temPermissaoGestao(ctxPerm, "fin.caixa_excluir");
  const ehAutor = caixaMes.aberto_por === auth.dados.usuario.id;
  if (!podeExcluirQualquer && !ehAutor) {
    return jsonErro(
      "Você só pode excluir a abertura do caixa que você mesmo realizou, ou solicite permissão ao ADM.",
      403,
    );
  }

  const { count: qtdMovs } = await db
    .from("caixa_movimentacoes")
    .select("id", { count: "exact", head: true })
    .eq("caixa_mes_id", caixaMesId)
    .eq("grupo_id", grupoId);

  if ((qtdMovs ?? 0) > 0) {
    return jsonErro(
      "Exclua as movimentações manuais deste mês antes de excluir a abertura do caixa.",
      409,
    );
  }

  const { error } = await db
    .from("caixa_meses")
    .delete()
    .eq("id", caixaMesId)
    .eq("grupo_id", grupoId);

  if (error) {
    return jsonErro("Não foi possível excluir a abertura do caixa.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.usuario.id,
    acao: "caixa_mes_abertura_excluida",
    entidade: "caixa_meses",
    entidadeId: caixaMesId,
    antes: {
      ano: caixaMes.ano,
      mes: caixaMes.mes,
      saldo_inicial: Number(caixaMes.saldo_inicial),
      observacao_abertura: caixaMes.observacao_abertura ?? null,
      aberto_por: caixaMes.aberto_por ?? null,
      aberto_em: caixaMes.aberto_em,
    },
  });

  return jsonOk({ ok: true });
}
