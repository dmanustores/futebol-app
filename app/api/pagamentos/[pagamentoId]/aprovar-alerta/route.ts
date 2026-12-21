import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/pagamentos/[pagamentoId]/aprovar-alerta
 * Somente ADM ou superadmin.
 * Confirma a conferência de um comprovante com alerta de pagador divergente
 * ou ressalva de Pix conjunto, removendo o aviso pendente de conferência.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ pagamentoId: string }> },
) {
  try {
    const { pagamentoId } = await context.params;

  const db = getDb();
  const { data: pag, error } = await db
    .from("pagamentos")
    .select(
      "id, inscricao_id, contestado, estornado, alerta_adm, pagador_comprovante, pix_conjunto_ressalva, inscricoes!inner(id, jogos!inner(grupo_id))",
    )
    .eq("id", pagamentoId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!pag) return jsonErro("pagamento_nao_encontrado", 404);

  const insc = Array.isArray(pag.inscricoes) ? pag.inscricoes[0] : pag.inscricoes;
  const jogo = Array.isArray(insc.jogos) ? insc.jogos[0] : insc.jogos;

  const auth = await exigirPermissaoAcao(jogo.grupo_id, "fin.aprovar_pix");
  if (!auth.ok) return auth.resposta;

  if (pag.contestado || pag.estornado) {
    return jsonErro(
      "Não é possível aprovar um pagamento já contestado ou estornado.",
      409,
      "pagamento_inativo",
    );
  }

  if (!pag.alerta_adm && !pag.pix_conjunto_ressalva) {
    return jsonOk({ ok: true });
  }

  const { error: erroUpdate } = await db
    .from("pagamentos")
    .update({
      alerta_adm: null,
      pix_conjunto_ressalva: false,
    })
    .eq("id", pagamentoId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: jogo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "pagamento_alerta_aprovado",
    entidade: "pagamentos",
    entidadeId: pagamentoId,
    antes: {
      alerta_adm: pag.alerta_adm,
      pagador_comprovante: pag.pagador_comprovante,
      pix_conjunto_ressalva: Boolean(pag.pix_conjunto_ressalva),
    },
    depois: {
      alerta_adm: null,
      pix_conjunto_ressalva: false,
    },
  });

  return jsonOk({ ok: true });
  } catch (err) {
    return jsonErro("erro_interno", 500, "erro_interno", err);
  }
}
