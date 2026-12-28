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
 * DELETE /api/grupos/[grupoId]/caixa/[caixaMesId]/movimentacoes/[movimentacaoId]
 * Remove uma movimentação de um mês aberto.
 * Permitido para quem tem `fin.caixa_excluir` ou para quem lançou (`criado_por`) com `fin.caixa`.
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

  const auth = await exigirPermissaoAlgumaAcao(grupoId, [
    "fin.caixa",
    "fin.caixa_excluir",
  ]);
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
    .select(
      "id, tipo, categoria, descricao, valor, data_movimentacao, hora_movimentacao, criado_por",
    )
    .eq("id", movimentacaoId)
    .eq("caixa_mes_id", caixaMesId)
    .eq("grupo_id", grupoId)
    .maybeSingle();

  if (!mov) return jsonErro("Movimentação não encontrada.", 404);

  const ctxPerm = {
    isSuperadmin: auth.dados.usuario.is_superadmin,
    modoJogadorSimulado: ehModoJogadorSimulado(auth.dados.usuario),
    papelAdm: Boolean(auth.dados.membro?.papel_adm),
    papelFiscal: Boolean(auth.dados.membro?.papel_fiscal),
    permissoes: auth.dados.permissoes,
  };
  const podeExcluirQualquer = temPermissaoGestao(ctxPerm, "fin.caixa_excluir");
  const ehAutor = mov.criado_por === auth.dados.usuario.id;
  if (!podeExcluirQualquer && !ehAutor) {
    return jsonErro(
      "Você só pode excluir os lançamentos que você mesmo registrou, ou solicite permissão ao ADM.",
      403,
    );
  }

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
      hora_movimentacao: mov.hora_movimentacao ?? null,
      criado_por: mov.criado_por ?? null,
    },
  });

  return jsonOk({ ok: true });
}
