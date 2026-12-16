import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * POST /api/advertencias/[advertenciaId]/revogar
 * Somente ADM do grupo ou superadmin revoga uma advertência ativa.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ advertenciaId: string }> },
) {
  const { advertenciaId } = await context.params;
  const db = getDb();

  const { data: adv, error } = await db
    .from("advertencias")
    .select("id, membro_id, ativa, motivo, membros!inner(grupo_id)")
    .eq("id", advertenciaId)
    .maybeSingle();

  if (error) return jsonErro("falha_banco", 500);
  if (!adv) return jsonErro("advertencia_nao_encontrada", 404);

  const membro = Array.isArray(adv.membros) ? adv.membros[0] : adv.membros;
  const auth = await exigirPermissaoAcao(membro.grupo_id, "mem.advertencias");
  if (!auth.ok) return auth.resposta;

  if (!adv.ativa) {
    return jsonErro("Esta advertência já foi encerrada ou revogada.", 409, "ja_inativa");
  }

  const { error: erroUpdate } = await db
    .from("advertencias")
    .update({
      ativa: false,
      revogada_por: auth.dados.usuario.id,
    })
    .eq("id", advertenciaId)
    .eq("ativa", true);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: membro.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "advertencia_revogada",
    entidade: "advertencias",
    entidadeId: advertenciaId,
    antes: { ativa: true, motivo: adv.motivo },
    depois: { ativa: false },
  });

  return jsonOk({ ok: true });
}
