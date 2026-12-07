import { perfilRankingSchema } from "@/src/schemas/perfil";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/me/perfil-ranking
 * Atualiza preferências individuais do membro no grupo:
 * - `mostrarNoRanking` (visibilidade no ranking e modal de colegas)
 * - `numeroCamisa` (1..99 opcional ou null)
 */
export async function PATCH(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  const body = await request.json().catch(() => null);
  const parsed = perfilRankingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "Dados inválidos.",
      400,
      "dados_invalidos",
    );
  }

  const { grupoId, mostrarNoRanking, numeroCamisa } = parsed.data;
  const usuarioId = auth.dados.id;
  const db = getDb();

  const { data: membro, error: errBusca } = await db
    .from("membros")
    .select("id, mostrar_no_ranking, numero_camisa")
    .eq("usuario_id", usuarioId)
    .eq("grupo_id", grupoId)
    .eq("status", "ativo")
    .maybeSingle();

  if (errBusca) return jsonErro("falha_banco", 500);
  if (!membro) {
    return jsonErro("Vínculo ativo no grupo não encontrado.", 404);
  }

  const updatePayload: Record<string, unknown> = {};
  if (mostrarNoRanking !== undefined) {
    updatePayload.mostrar_no_ranking = mostrarNoRanking;
  }
  if (numeroCamisa !== undefined) {
    updatePayload.numero_camisa = numeroCamisa;
  }

  const { data: atualizado, error: errUpdate } = await db
    .from("membros")
    .update(updatePayload)
    .eq("id", membro.id)
    .select("id, mostrar_no_ranking, numero_camisa")
    .maybeSingle();

  if (errUpdate || !atualizado) {
    return jsonErro("Não foi possível salvar as preferências.", 500);
  }

  await registrarLog({
    grupoId,
    usuarioId,
    acao: "perfil_ranking_atualizado",
    entidade: "membros",
    entidadeId: membro.id as string,
    antes: {
      mostrar_no_ranking: membro.mostrar_no_ranking,
      numero_camisa: membro.numero_camisa,
    },
    depois: updatePayload,
  });

  return jsonOk({
    ok: true,
    mostrarNoRanking: atualizado.mostrar_no_ranking as boolean,
    numeroCamisa: (atualizado.numero_camisa as number | null) ?? null,
  });
}
