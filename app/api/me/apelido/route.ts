import { atualizarApelidoSchema } from "@/src/schemas/membros";
import { getDb } from "@/src/server/db";
import { exigirSessao, jsonErro, jsonOk } from "@/src/server/guards";
import { registrarLog } from "@/src/server/logs";

/**
 * PATCH /api/me/apelido
 * Permite ao próprio jogador alterar seu apelido em um grupo ativo quando quiser.
 */
export async function PATCH(request: Request) {
  const auth = await exigirSessao();
  if (!auth.ok) return auth.resposta;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonErro("json_invalido", 400);
  }

  const parsed = atualizarApelidoSchema.safeParse(body);
  if (!parsed.success) {
    return jsonErro(
      parsed.error.issues[0]?.message ?? "dados_invalidos",
      400,
      "validacao",
    );
  }

  const { grupoId, apelido } = parsed.data;
  const db = getDb();

  const { data: membro, error: erroBusca } = await db
    .from("membros")
    .select("id, apelido, status")
    .eq("grupo_id", grupoId)
    .eq("usuario_id", auth.dados.id)
    .eq("status", "ativo")
    .maybeSingle();

  if (erroBusca) return jsonErro("falha_banco", 500);
  if (!membro) return jsonErro("membro_nao_encontrado", 404);

  if (membro.apelido === apelido) {
    return jsonOk({ ok: true, apelido });
  }

  const { error: erroUpdate } = await db
    .from("membros")
    .update({ apelido })
    .eq("id", membro.id);

  if (erroUpdate) return jsonErro("falha_banco", 500);

  await registrarLog({
    grupoId,
    usuarioId: auth.dados.id,
    acao: "apelido_atualizado",
    entidade: "membros",
    entidadeId: membro.id,
    antes: { apelido: membro.apelido },
    depois: { apelido },
  });

  return jsonOk({ ok: true, apelido });
}
