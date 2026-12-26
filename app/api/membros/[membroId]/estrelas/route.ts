import { atualizarEstrelasSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirPermissaoAcao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/membros/[membroId]/estrelas
 * Somente ADM do grupo ou superadmin.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ membroId: string }> },
) {
  const { membroId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarEstrelasSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const db = getDb();
  const { data: alvo, error: erroBusca } = await db
    .from("membros")
    .select("id, grupo_id, estrelas, posicao, status")
    .eq("id", membroId)
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!alvo) return jsonErro("membro_nao_encontrado", 404);

  const auth = await exigirPermissaoAcao(alvo.grupo_id, "mem.estrelas");
  if (!auth.ok) return auth.resposta;

  const { estrelas } = parsed.data;

  if (alvo.posicao === "goleiro" && estrelas !== null) {
    return jsonErro(
      "Goleiros não utilizam estrelas.",
      400,
      "goleiro_sem_estrelas",
    );
  }

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ estrelas })
    .eq("id", membroId);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId: alvo.grupo_id,
    usuarioId: auth.dados.usuario.id,
    acao: "estrelas_atualizadas",
    entidade: "membros",
    entidadeId: membroId,
    antes: { estrelas: alvo.estrelas },
    depois: { estrelas },
  });

  return jsonOk({ ok: true, estrelas });
}
